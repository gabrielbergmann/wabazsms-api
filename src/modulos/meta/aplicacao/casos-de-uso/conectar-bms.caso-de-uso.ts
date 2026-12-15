import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { BmMeta, WabaMeta } from '../../dominio/conta-meta';
import { MetaErros } from '../../dominio/meta.erros';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { AGENDADOR_META, type AgendadorMetaPorta } from '../portas/agendador-meta.porta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import {
  type BmDaConta,
  META_GRAPH,
  type MetaGraphPorta,
  type OrigemWaba,
  type TokenInspecionado,
  type WabaGraph,
} from '../portas/meta-graph.porta';
import {
  TENTATIVA_CONEXAO_META,
  type TentativaConexaoMetaPorta,
} from '../portas/tentativa-conexao-meta.porta';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { chamarMetaNaRequisicao, lerMetaSePermitido } from './chamada-meta';
import { type BmVisao, bmVisao, contextoToken, type WabaVisao, wabaVisao } from './visoes-meta';

/** Teto de BMs num login: 3 leituras por BM dentro da requisição. */
export const MAXIMO_BMS_POR_CONEXAO = 100;
/** BMs lidas na Meta ao mesmo tempo (RNF05a). */
const LEITURAS_SIMULTANEAS = 5;

const PERMISSAO_BMS = 'business_management';
const PERMISSAO_WABAS = 'whatsapp_business_management';

export interface EntradaConectarBms {
  organizacaoId: string;
  usuarioId: string;
  codigo: string;
  estado: string;
  ip?: string;
  rastreio?: string;
}

export interface BmConectada {
  bm: BmVisao;
  wabas: WabaVisao[];
  reautorizada: boolean;
  /** Falso se a Meta recusou a lista de contas do WhatsApp desta BM (RF04a). */
  contasLidas: boolean;
}

export interface ResultadoConexaoBms {
  conexoes: BmConectada[];
  /** WABAs marcadas na Meta que não são de nenhuma BM marcada (RF03c). */
  contasIgnoradas: number;
}

interface BmLida extends BmDaConta {
  /** `null` quando a Meta recusou a lista. */
  proprias: WabaGraph[] | null;
  deClientes: WabaGraph[] | null;
}

/**
 * Conecta ou reautoriza as BMs marcadas no login da Meta (RF03a a RF05, ADR-002, 019 e 020):
 * consome o `state`, troca o `code` pelo token no servidor, lê as BMs e WABAs que o token
 * permite e grava cada BM com o token cifrado. Todas as leituras vêm antes da primeira
 * gravação: se a Meta recusar, nada é gravado.
 */
@Injectable()
export class ConectarBmsCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(TENTATIVA_CONEXAO_META) private readonly tentativas: TentativaConexaoMetaPorta,
    @Inject(META_GRAPH) private readonly graph: MetaGraphPorta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
    @Inject(AGENDADOR_META) private readonly agendador: AgendadorMetaPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaConectarBms): Promise<ResultadoConexaoBms> {
    exigirMetaHabilitada(this.opcoes);
    const tentativa = await this.tentativas.consumir(entrada.estado);
    if (
      tentativa?.usuarioId !== entrada.usuarioId ||
      tentativa.organizacaoId !== entrada.organizacaoId
    ) {
      throw MetaErros.conexaoExpirada();
    }

    const { token, permissoes } = await this.obterToken(entrada.codigo);
    const lidas = await this.lerBms(token, await this.bmsPermitidas(token, permissoes));
    const permitidas = permissoes.get(PERMISSAO_WABAS) ?? null;
    const porBm = distribuirWabas(lidas, permitidas);

    const encontradas = [...porBm.values()].flat().map((waba) => waba.id);
    const conexoes: BmConectada[] = [];
    for (const lida of lidas) {
      const wabas = porBm.get(lida.id) ?? [];
      conexoes.push(
        await this.transacao.emTransacao(() =>
          this.gravar(entrada, token, lida, wabas, encontradas),
        ),
      );
    }
    const achadas = new Set(encontradas);
    return {
      conexoes,
      contasIgnoradas: (permitidas ?? []).filter((id) => !achadas.has(id)).length,
    };
  }

  /** Troca, confere e alonga o token; o de longa duração tem as mesmas permissões. */
  private async obterToken(
    codigo: string,
  ): Promise<{ token: string; permissoes: TokenInspecionado['permissoes'] }> {
    const recusa = (): ReturnType<typeof MetaErros.codigoInvalido> => MetaErros.codigoInvalido();
    const token = await chamarMetaNaRequisicao(
      'trocar-codigo',
      () => this.graph.trocarCodigoPorToken(codigo),
      recusa,
    );
    const { valido, expira, permissoes } = await chamarMetaNaRequisicao(
      'conferir-token',
      () => this.graph.inspecionarToken(token),
      recusa,
    );
    if (!valido) throw MetaErros.codigoInvalido();
    if (!permissoes.has(PERMISSAO_BMS) || !permissoes.has(PERMISSAO_WABAS)) {
      throw MetaErros.permissaoNaoConcedida();
    }
    if (!expira) return { token, permissoes };
    const longo = await chamarMetaNaRequisicao(
      'alongar-token',
      () => this.graph.alongarToken(token),
      recusa,
    );
    return { token: longo, permissoes };
  }

  /** BMs marcadas; com "todas", a Meta omite os ids e a lista vem do usuário (RF03b). */
  private async bmsPermitidas(
    token: string,
    permissoes: TokenInspecionado['permissoes'],
  ): Promise<BmDaConta[]> {
    const marcadas = permissoes.get(PERMISSAO_BMS) ?? null;
    const bms =
      marcadas?.map((id) => ({ id, nome: null })) ??
      (await chamarMetaNaRequisicao(
        'listar-bms',
        () => this.graph.listarBms(token),
        () => MetaErros.permissaoNaoConcedida(),
      ));
    if (bms.length === 0) throw MetaErros.nenhumaBm();
    if (bms.length > MAXIMO_BMS_POR_CONEXAO) throw MetaErros.bmsDemais(MAXIMO_BMS_POR_CONEXAO);
    return bms;
  }

  private async lerBms(token: string, bms: BmDaConta[]): Promise<BmLida[]> {
    const lidas: BmLida[] = [];
    for (let inicio = 0; inicio < bms.length; inicio += LEITURAS_SIMULTANEAS) {
      const lote = bms.slice(inicio, inicio + LEITURAS_SIMULTANEAS);
      lidas.push(...(await Promise.all(lote.map((bm) => this.lerBm(token, bm)))));
    }
    return lidas;
  }

  private async lerBm(token: string, bm: BmDaConta): Promise<BmLida> {
    const listar = (origem: OrigemWaba): Promise<WabaGraph[] | null> =>
      this.lerSePermitido('listar-wabas', () => this.graph.listarWabasDaBm(token, bm.id, origem));
    const [dados, proprias, deClientes] = await Promise.all([
      bm.nome === null ? this.lerSePermitido('ler-bm', () => this.graph.lerBm(token, bm.id)) : bm,
      listar('PROPRIA'),
      listar('CLIENTE'),
    ]);
    return { id: bm.id, nome: dados?.nome ?? null, proprias, deClientes };
  }

  private lerSePermitido<T>(operacao: string, chamada: () => Promise<T>): Promise<T | null> {
    return chamarMetaNaRequisicao(
      operacao,
      () => lerMetaSePermitido(chamada),
      () => MetaErros.codigoInvalido(),
    );
  }

  private async gravar(
    entrada: EntradaConectarBms,
    token: string,
    lida: BmLida,
    wabasGraph: WabaGraph[],
    encontradas: string[],
  ): Promise<BmConectada> {
    const agora = this.relogio.agora();
    const existente = await this.bms.buscarPorMetaId(entrada.organizacaoId, lida.id);
    const bmId = existente?.id ?? this.geradorId.gerar();
    const bm: BmMeta = {
      ...(existente ?? {
        id: bmId,
        organizacaoId: entrada.organizacaoId,
        metaBmId: lida.id,
        limiteMensagens: null,
        maxNumeros: null,
        conectadaEm: agora,
        conectadaPorUsuarioId: entrada.usuarioId,
        ultimaSincronizacaoEm: null,
        erroSincronizacao: null,
        criadoEm: agora,
      }),
      nome: lida.nome ?? existente?.nome ?? null,
      status: 'CONECTADA',
      tokenCifrado: this.cifrador.cifrar(token, contextoToken(bmId)),
      motivoReautorizacao: null,
      reautorizadaEm: existente === null ? null : agora,
      sincronizacaoSolicitadaEm: agora,
      atualizadoEm: agora,
    };
    await this.bms.salvar(bm);

    for (const waba of wabasGraph) await this.gravarWaba(bm, waba, agora);
    // A escolha nova substitui a anterior (RF05), só quando a lista da BM veio inteira.
    if (lida.proprias !== null && lida.deClientes !== null) {
      await this.wabas.apagarDaBmExceto(bmId, encontradas);
    }

    await this.auditoria.registrar({
      acao: existente === null ? 'meta.bm_conectada' : 'meta.bm_reautorizada',
      atorTipo: 'USUARIO',
      atorId: entrada.usuarioId,
      organizacaoId: entrada.organizacaoId,
      recursoTipo: 'meta_bm',
      recursoId: bmId,
      ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
      ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
      dados: { metaBmId: lida.id, metaWabaIds: wabasGraph.map((waba) => waba.id) },
    });
    this.transacao.aposConfirmar(() => this.agendador.sincronizarBm(bmId));
    const gravadas: WabaMeta[] = await this.wabas.listarDaBm(bmId);
    return {
      bm: bmVisao(bm),
      wabas: gravadas.map((waba) => wabaVisao(waba, bm.status)),
      reautorizada: existente !== null,
      contasLidas: lida.proprias !== null,
    };
  }

  private async gravarWaba(bm: BmMeta, lida: WabaGraph, agora: Date): Promise<void> {
    const existente = await this.wabas.buscarPorMetaId(bm.organizacaoId, lida.id);
    await this.wabas.salvar({
      ...(existente ?? {
        id: this.geradorId.gerar(),
        organizacaoId: bm.organizacaoId,
        metaWabaId: lida.id,
        situacaoConta: 'NORMAL',
        ultimoAlertaTipo: null,
        ultimoAlertaEm: null,
        sincronizadaEm: null,
        criadoEm: agora,
      }),
      bmId: bm.id,
      nome: lida.nome,
      saude: lida.saude,
      motivosSaude: lida.motivosSaude,
      limiteMensagens: lida.limiteMensagens,
      // A sincronização assina os webhooks de novo (ADR-021).
      webhooksAssinadosEm: null,
      atualizadoEm: agora,
    });
  }
}

/**
 * WABAs permitidas de cada BM. A mesma WABA pode ser própria de uma BM e de cliente de outra:
 * fica com a dona; a organização tem uma linha só por WABA.
 */
function distribuirWabas(
  bms: readonly BmLida[],
  permitidas: readonly string[] | null,
): Map<string, WabaGraph[]> {
  const porBm = new Map<string, WabaGraph[]>(bms.map((bm) => [bm.id, []]));
  const vistas = new Set<string>();
  for (const origem of ['proprias', 'deClientes'] as const) {
    for (const bm of bms) {
      for (const waba of bm[origem] ?? []) {
        if (vistas.has(waba.id) || (permitidas !== null && !permitidas.includes(waba.id))) continue;
        vistas.add(waba.id);
        porBm.get(bm.id)?.push(waba);
      }
    }
  }
  return porBm;
}
