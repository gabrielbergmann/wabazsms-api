import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  PUBLICADOR_TEMPO_REAL,
  type PublicadorTempoReal,
} from '../../../../compartilhado/aplicacao/tempo-real.porta';
import type {
  AcaoAtivacao,
  AtivacaoWaba,
  EtapaAtivacaoWaba,
} from '../../dominio/ativacao-waba.entidade';
import { digitosTelefone } from '../../dominio/conta-meta';
import { FalhaMeta } from '../../dominio/falha-meta';
import {
  esperaAntesDaTentativa,
  type FalhaMetaTraduzida,
  tentativasMaximas,
  traduzirFalhaMeta,
} from '../../dominio/tradutor-erro-meta';
import { OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { AGENDADOR_META, type AgendadorMetaPorta } from '../portas/agendador-meta.porta';
import {
  ATIVACAO_WABA_REPOSITORIO,
  type AtivacaoWabaRepositorio,
} from '../portas/ativacao-waba.repositorio';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { GERADOR_PIN, type GeradorPinPorta } from '../portas/gerador-pin.porta';
import { META_GRAPH, type MetaGraphPorta } from '../portas/meta-graph.porta';
import { NOTIFICADOR_META, type NotificadorMetaPorta } from '../portas/notificador-meta.porta';
import { PEDIDOS_CONSULTA, type PedidosConsultaPorta } from '../portas/pedidos-consulta.porta';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { MarcarBmExigeReautorizacaoCasoDeUso } from './marcar-bm-exige-reautorizacao.caso-de-uso';
import { contextoPin, contextoToken } from './visoes-meta';

/** Etapa marcada "em execução" há mais que isto: o processo caiu no meio da chamada. */
export const EXECUCAO_ABANDONADA_MS = 2 * 60_000;

export type ResultadoAvanco =
  | 'IGNORADA'
  | 'EM_EXECUCAO'
  | 'AGUARDANDO'
  | 'PARADA'
  | 'AVANCOU'
  | 'REPETIRA'
  | 'CONCLUIDA'
  | 'FALHOU';

type AcaoChamada = Extract<
  AcaoAtivacao,
  { tipo: 'ADICIONAR_NUMERO' | 'PEDIR_CODIGO' | 'CONFIRMAR_CODIGO' | 'REGISTRAR_NUMERO' }
>;

interface ChamadaPendente {
  acao: AcaoChamada;
  /** Etapa preparada: a conclusão só vale se a ativação ainda estiver nela. */
  etapa: EtapaAtivacaoWaba;
  /** Início da chamada (antes de ir à Meta). */
  iniciadaEm: Date;
  bmId: string;
  token: string;
  metaWabaId: string;
  metaNumeroId: string | null;
  nomeExibicao: string;
  pin: string | null;
}

type Preparo = { fim: ResultadoAvanco } | { chamada: ChamadaPendente };

type ResultadoChamada =
  | { tipo: 'SUCESSO'; metaNumeroId: string | null }
  | { tipo: 'FALHA'; falha: FalhaMetaTraduzida; motivo: string | null };

/**
 * Executa a próxima etapa da ativação (RF16 a RF24, ADR-004): bloqueia a linha, decide pelo
 * estado gravado e pelo pedido, grava "etapa em execução", chama a Meta fora da transação e
 * grava o resultado. Publica `pedido.atualizado` a cada mudança e notifica no fim.
 * Idempotente: repetir o job não refaz etapa concluída.
 */
@Injectable()
export class AvancarAtivacaoWabaCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(META_GRAPH) private readonly graph: MetaGraphPorta,
    @Inject(ATIVACAO_WABA_REPOSITORIO) private readonly ativacoes: AtivacaoWabaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(PEDIDOS_CONSULTA) private readonly pedidos: PedidosConsultaPorta,
    @Inject(AGENDADOR_META) private readonly agendador: AgendadorMetaPorta,
    @Inject(NOTIFICADOR_META) private readonly notificador: NotificadorMetaPorta,
    @Inject(GERADOR_PIN) private readonly geradorPin: GeradorPinPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(PUBLICADOR_TEMPO_REAL) private readonly tempoReal: PublicadorTempoReal,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly marcarReautorizacao: MarcarBmExigeReautorizacaoCasoDeUso,
  ) {}

  async executar(entrada: { ativacaoId: string }): Promise<ResultadoAvanco> {
    const preparo = await this.transacao.emTransacao(() => this.preparar(entrada.ativacaoId));
    if ('fim' in preparo) return preparo.fim;
    const resultado = await this.chamar(preparo.chamada);
    return this.transacao.emTransacao(() =>
      this.concluir(entrada.ativacaoId, preparo.chamada, resultado),
    );
  }

  private async preparar(ativacaoId: string): Promise<Preparo> {
    const ativacao = await this.ativacoes.bloquearPorId(ativacaoId);
    if (ativacao?.status !== 'EM_ANDAMENTO') return { fim: 'IGNORADA' };
    const agora = this.relogio.agora();
    const inicial = ativacao.paraProps();
    if (inicial.etapaEmExecucao && !ativacao.execucaoAbandonada(agora, EXECUCAO_ABANDONADA_MS)) {
      return { fim: 'EM_EXECUCAO' };
    }
    const pedido = await this.pedidos.consultar(inicial.pedidoId);
    // REINICIAR e RECEBER_CODIGO não chamam a Meta: a decisão seguinte é tomada na hora.
    for (let passo = 0; passo < 3; passo += 1) {
      const acao = ativacao.decidir(pedido, agora, this.opcoes.ativacaoPrazoMaximoMs);
      switch (acao.tipo) {
        case 'NENHUMA':
          return { fim: 'IGNORADA' };
        case 'AGUARDAR':
          if (inicial.etapaEmExecucao || ativacao.etapa !== inicial.etapa) {
            ativacao.pausar(agora);
            await this.gravar(ativacao, inicial.etapa);
          }
          return { fim: 'AGUARDANDO' };
        case 'FALHAR':
          ativacao.falhar(acao.codigo, null, agora);
          await this.gravar(ativacao, inicial.etapa);
          return { fim: 'FALHOU' };
        case 'REINICIAR':
          ativacao.reiniciar(agora);
          break;
        case 'RECEBER_CODIGO':
          ativacao.codigoRecebido(agora);
          break;
        default:
          if (ativacao.aguardandoRepeticao(agora)) return { fim: 'AGUARDANDO' };
          return this.prepararChamada(ativacao, acao, inicial.etapa, agora);
      }
    }
    throw new Error(`ativacao ${ativacaoId} sem decisao depois de 3 passos`);
  }

  private async prepararChamada(
    ativacao: AtivacaoWaba,
    acao: AcaoChamada,
    etapaInicial: string,
    agora: Date,
  ): Promise<Preparo> {
    const p = ativacao.paraProps();
    const waba = p.wabaId === null ? null : await this.wabas.buscarPorId(p.wabaId);
    const bm = waba === null ? null : await this.bms.buscarPorId(waba.bmId);
    if (bm?.status !== 'CONECTADA') {
      // RF12: parada na etapa em que está até a BM ser reautorizada (ou o prazo acabar).
      ativacao.pausar(agora);
      await this.gravar(ativacao, etapaInicial);
      return { fim: 'PARADA' };
    }
    let pin: string | null = null;
    if (acao.tipo === 'REGISTRAR_NUMERO') {
      // O PIN é gravado antes do `register`: a repetição usa o mesmo (ADR-006).
      const contexto = contextoPin(p.id);
      const pinCifrado =
        ativacao.pinCifrado ?? this.cifrador.cifrar(this.geradorPin.gerar(), contexto);
      ativacao.definirPin(pinCifrado);
      pin = this.cifrador.decifrar(pinCifrado, contexto);
    }
    ativacao.iniciarExecucao(agora);
    await this.gravar(ativacao, etapaInicial);
    return {
      chamada: {
        acao,
        etapa: ativacao.etapa,
        iniciadaEm: agora,
        bmId: bm.id,
        token: this.cifrador.decifrar(bm.tokenCifrado, contextoToken(bm.id)),
        metaWabaId: p.metaWabaId,
        metaNumeroId: p.metaNumeroId,
        nomeExibicao: p.nomeExibicao,
        pin,
      },
    };
  }

  private async chamar(chamada: ChamadaPendente): Promise<ResultadoChamada> {
    const { acao, token } = chamada;
    try {
      switch (acao.tipo) {
        case 'ADICIONAR_NUMERO':
          return await this.adicionar(chamada, acao.numeroTelefone);
        case 'PEDIR_CODIGO':
          await this.graph.pedirCodigo(token, numeroDaMeta(chamada));
          break;
        case 'CONFIRMAR_CODIGO':
          await this.graph.confirmarCodigo(token, numeroDaMeta(chamada), acao.digitos);
          break;
        case 'REGISTRAR_NUMERO':
          await this.graph.registrarNumero(token, numeroDaMeta(chamada), chamada.pin ?? '');
          break;
      }
      return { tipo: 'SUCESSO', metaNumeroId: null };
    } catch (erro) {
      if (!(erro instanceof FalhaMeta)) throw erro;
      return { tipo: 'FALHA', falha: traduzirFalhaMeta(erro, acao.tipo), motivo: erro.motivo };
    }
  }

  /** `2388012` (número já na WABA): busca o id na listagem da WABA e segue. */
  private async adicionar(
    chamada: ChamadaPendente,
    numeroTelefone: string,
  ): Promise<ResultadoChamada> {
    try {
      const { metaNumeroId } = await this.graph.adicionarNumero(
        chamada.token,
        chamada.metaWabaId,
        digitosTelefone(numeroTelefone),
        chamada.nomeExibicao,
      );
      return { tipo: 'SUCESSO', metaNumeroId };
    } catch (erro) {
      if (!(erro instanceof FalhaMeta)) throw erro;
      const falha = traduzirFalhaMeta(erro, 'ADICIONAR_NUMERO');
      if (falha.classe !== 'JA_EXISTE') return { tipo: 'FALHA', falha, motivo: erro.motivo };
      const numeros = await this.graph.listarNumeros(chamada.token, chamada.metaWabaId);
      const existente = numeros.find(
        (numero) => digitosTelefone(numero.numeroExibicao) === digitosTelefone(numeroTelefone),
      );
      return existente === undefined
        ? {
            tipo: 'FALHA',
            falha: {
              classe: 'PERMANENTE',
              codigoErro: 'META_NUMERO_RECUSADO',
              codigoMeta: falha.codigoMeta,
            },
            motivo: erro.motivo,
          }
        : { tipo: 'SUCESSO', metaNumeroId: existente.metaNumeroId };
    }
  }

  private async concluir(
    ativacaoId: string,
    chamada: ChamadaPendente,
    resultado: ResultadoChamada,
  ): Promise<ResultadoAvanco> {
    const ativacao = await this.ativacoes.bloquearPorId(ativacaoId);
    if (ativacao === null || !emExecucaoNaEtapa(ativacao, chamada.etapa)) return 'IGNORADA';
    const agora = this.relogio.agora();
    const etapaInicial = ativacao.etapa;
    if (resultado.tipo === 'SUCESSO') {
      await this.aplicarSucesso(ativacao, chamada, resultado.metaNumeroId, agora);
      await this.gravar(ativacao, etapaInicial);
      // `status` foi estreitado pela guarda acima; a transição pode tê-lo mudado.
      if (ativacao.paraProps().status === 'CONCLUIDA') return 'CONCLUIDA';
      this.enfileirar(ativacao, 0);
      return 'AVANCOU';
    }
    const { falha } = resultado;
    switch (falha.classe) {
      case 'JA_VERIFICADO':
        ativacao.codigoConfirmado(agora);
        await this.gravar(ativacao, etapaInicial);
        this.enfileirar(ativacao, 0);
        return 'AVANCOU';
      case 'REAUTORIZACAO':
        ativacao.pausar(agora);
        await this.gravar(ativacao, etapaInicial);
        this.transacao.aposConfirmar(async () => {
          await this.marcarReautorizacao.executar({ bmId: chamada.bmId, motivo: falha.motivo });
        });
        return 'PARADA';
      case 'TRANSITORIA': {
        const feitas = ativacao.registrarTentativaFalha(agora);
        if (feitas >= tentativasMaximas(chamada.acao.tipo, this.opcoes.ativacaoTentativas)) {
          ativacao.falhar('META_INDISPONIVEL', falha.codigoMeta, agora);
          await this.gravar(ativacao, etapaInicial);
          return 'FALHOU';
        }
        await this.gravar(ativacao, etapaInicial);
        this.enfileirar(ativacao, esperaAntesDaTentativa(feitas), `t${String(feitas)}`);
        return 'REPETIRA';
      }
      case 'PERMANENTE':
        ativacao.falhar(falha.codigoErro, falha.codigoMeta, agora, resultado.motivo);
        await this.gravar(ativacao, etapaInicial);
        return 'FALHOU';
      case 'JA_EXISTE':
        throw new Error('JA_EXISTE resolvido na chamada de adicionar');
    }
  }

  private async aplicarSucesso(
    ativacao: AtivacaoWaba,
    chamada: ChamadaPendente,
    metaNumeroId: string | null,
    agora: Date,
  ): Promise<void> {
    const { acao } = chamada;
    switch (acao.tipo) {
      case 'ADICIONAR_NUMERO':
        ativacao.numeroAdicionado(acao.numeroTelefone, metaNumeroId ?? '', agora);
        return;
      case 'PEDIR_CODIGO':
        ativacao.codigoSolicitado(agora, chamada.iniciadaEm);
        return;
      case 'CONFIRMAR_CODIGO':
        ativacao.codigoConfirmado(agora);
        return;
      case 'REGISTRAR_NUMERO': {
        ativacao.registrado(agora);
        const p = ativacao.paraProps();
        await this.auditoria.registrar({
          acao: 'meta.numero_registrado',
          atorTipo: 'SISTEMA',
          organizacaoId: p.organizacaoId,
          recursoTipo: 'ativacao_waba',
          recursoId: p.id,
          dados: { pedidoId: p.pedidoId, wabaId: p.wabaId, metaNumeroId: p.metaNumeroId },
        });
        // RF17a: o número aparece na WABA sem esperar a rotina nem o "Sincronizar".
        this.transacao.aposConfirmar(() => this.agendador.sincronizarBm(chamada.bmId, p.id));
      }
    }
  }

  /** Grava; se a etapa ou o status mudaram, publica o SSE e, no fim, notifica (RF23). */
  private async gravar(ativacao: AtivacaoWaba, etapaInicial: string): Promise<void> {
    await this.ativacoes.salvar(ativacao);
    const p = ativacao.paraProps();
    if (p.etapa === etapaInicial && p.status === 'EM_ANDAMENTO') return;
    this.transacao.aposConfirmar(
      () =>
        this.tempoReal.publicar(p.organizacaoId, {
          tipo: 'pedido.atualizado',
          dados: { id: p.pedidoId },
        }),
      `sse-ativacao-${p.id}`,
    );
    if (p.status === 'EM_ANDAMENTO') return;
    const aviso = {
      organizacaoId: p.organizacaoId,
      ativacaoId: p.id,
      pedidoId: p.pedidoId,
      usuarioId: p.criadoPorUsuarioId,
      mensagem:
        p.status === 'CONCLUIDA'
          ? `O número ${p.numeroTelefone ?? ''} foi ativado na WABA com o nome "${p.nomeExibicao}".`
          : (p.erroMensagem ?? ''),
    };
    if (p.status === 'CONCLUIDA') await this.notificador.ativacaoConcluida(aviso);
    else await this.notificador.ativacaoFalhou(aviso);
  }

  private enfileirar(ativacao: AtivacaoWaba, atrasoMs: number, sufixo?: string): void {
    const rotulo = sufixo === undefined ? ativacao.etapa : `${ativacao.etapa}-${sufixo}`;
    this.transacao.aposConfirmar(() =>
      this.agendador.avancarAtivacao(ativacao.id, rotulo, atrasoMs),
    );
  }
}

/**
 * Outro job pode ter retomado uma execução dada como abandonada e já concluído a etapa: a
 * conclusão atrasada é descartada em vez de aplicar a transição de novo.
 */
function emExecucaoNaEtapa(ativacao: AtivacaoWaba, etapa: EtapaAtivacaoWaba): boolean {
  const p = ativacao.paraProps();
  return p.status === 'EM_ANDAMENTO' && p.etapaEmExecucao && p.etapa === etapa;
}

function numeroDaMeta(chamada: ChamadaPendente): string {
  if (chamada.metaNumeroId === null) throw new Error('etapa sem o id do numero na Meta');
  return chamada.metaNumeroId;
}
