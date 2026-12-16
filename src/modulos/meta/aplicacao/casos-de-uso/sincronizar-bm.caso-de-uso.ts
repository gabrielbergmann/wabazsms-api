import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  PUBLICADOR_TEMPO_REAL,
  type PublicadorTempoReal,
} from '../../../../compartilhado/aplicacao/tempo-real.porta';
import type { BmMeta } from '../../dominio/conta-meta';
import { FalhaMeta } from '../../dominio/falha-meta';
import { traduzirFalhaMeta } from '../../dominio/tradutor-erro-meta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { META_GRAPH, type MetaGraphPorta, type WabaGraph } from '../portas/meta-graph.porta';
import {
  NUMERO_WABA_REPOSITORIO,
  type NumeroWabaRepositorio,
} from '../portas/numero-waba.repositorio';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { lerMetaSePermitido } from './chamada-meta';
import { MarcarBmExigeReautorizacaoCasoDeUso } from './marcar-bm-exige-reautorizacao.caso-de-uso';
import { contextoToken } from './visoes-meta';
import { montarWaba, PERMISSAO_WABAS } from './waba-lida';

export type ResultadoSincronizacao = 'SINCRONIZADA' | 'IGNORADA' | 'REAUTORIZACAO';

const ERRO_TRANSITORIO = 'A Meta não respondeu na última sincronização. Tentaremos de novo.';
const ERRO_RECUSA = 'A Meta recusou a consulta desta BM. Tente sincronizar de novo mais tarde.';

/**
 * Sincroniza uma BM (RF07, RF09): BM, depois cada WABA e os números dela, numa transação por
 * WABA (até 3 chamadas por WABA, RNF05). Erro de token marca a BM (RF11); outro erro grava a
 * mensagem simples e é relançado para a retentativa da fila. A recusa da leitura da BM não
 * impede ler as WABAs e os números: o nome gravado fica e o limite, que é o mesmo da BM, vem
 * da WABA. Inclui antes as WABAs novas da BM (RF07a, ADR-024) e assina os webhooks da WABA que
 * ainda não os tem (ADR-021). Ao terminar, com ou sem erro da Meta, avisa o app (RF07b, ADR-025).
 */
@Injectable()
export class SincronizarBmCasoDeUso {
  constructor(
    @Inject(META_GRAPH) private readonly graph: MetaGraphPorta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
    @Inject(NUMERO_WABA_REPOSITORIO) private readonly numeros: NumeroWabaRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(PUBLICADOR_TEMPO_REAL) private readonly tempoReal: PublicadorTempoReal,
    private readonly marcarReautorizacao: MarcarBmExigeReautorizacaoCasoDeUso,
  ) {}

  async executar(entrada: { bmId: string }): Promise<ResultadoSincronizacao> {
    const bm = await this.bms.buscarPorId(entrada.bmId);
    if (bm?.status !== 'CONECTADA') return 'IGNORADA';
    try {
      await this.sincronizar(bm);
      this.avisarApp(bm);
      return 'SINCRONIZADA';
    } catch (erro) {
      if (!(erro instanceof FalhaMeta)) throw erro;
      const traduzida = traduzirFalhaMeta(erro, 'GESTAO');
      if (traduzida.classe === 'REAUTORIZACAO') {
        await this.bms.atualizar(bm.id, { sincronizacaoSolicitadaEm: null });
        await this.marcarReautorizacao.executar({ bmId: bm.id, motivo: traduzida.motivo });
        this.avisarApp(bm);
        return 'REAUTORIZACAO';
      }
      const agora = this.relogio.agora();
      await this.bms.atualizar(bm.id, {
        erroSincronizacao: traduzida.classe === 'TRANSITORIA' ? ERRO_TRANSITORIO : ERRO_RECUSA,
        sincronizacaoSolicitadaEm: null,
        atualizadoEm: agora,
      });
      this.avisarApp(bm);
      throw erro;
    }
  }

  /** Falha ao avisar só vai para o log: não desfaz nem repete a sincronização. */
  private avisarApp(bm: BmMeta): void {
    this.transacao.aposConfirmar(() =>
      this.tempoReal.publicar(bm.organizacaoId, {
        tipo: 'meta.bm_sincronizada',
        dados: { id: bm.id },
      }),
    );
  }

  private async sincronizar(bm: BmMeta): Promise<void> {
    const token = this.cifrador.decifrar(bm.tokenCifrado, contextoToken(bm.id));
    const bmGraph = await lerMetaSePermitido(() => this.graph.lerBm(token, bm.metaBmId));
    await this.incluirWabasNovas(bm, token);
    let limiteDasWabas: string | null = null;
    for (const waba of await this.wabas.listarDaBm(bm.id)) {
      const wabaGraph = await this.graph.lerWaba(token, waba.metaWabaId);
      const numeros = await this.graph.listarNumeros(token, waba.metaWabaId);
      limiteDasWabas ??= wabaGraph.limiteMensagens;
      const assinada =
        waba.webhooksAssinadosEm !== null || (await this.assinarWebhooks(token, waba.metaWabaId));
      const agora = this.relogio.agora();
      await this.transacao.emTransacao(async () => {
        await this.wabas.atualizar(waba.id, {
          nome: wabaGraph.nome,
          saude: wabaGraph.saude,
          motivosSaude: wabaGraph.motivosSaude,
          limiteMensagens: wabaGraph.limiteMensagens,
          webhooksAssinadosEm: assinada ? (waba.webhooksAssinadosEm ?? agora) : null,
          sincronizadaEm: agora,
          atualizadoEm: agora,
        });
        await this.numeros.substituirDaWaba(
          waba,
          numeros.map((numero) => ({ ...numero, sincronizadoEm: agora })),
          () => this.geradorId.gerar(),
        );
      });
    }
    const agora = this.relogio.agora();
    await this.bms.atualizar(bm.id, {
      ...(bmGraph === null
        ? { limiteMensagens: limiteDasWabas ?? bm.limiteMensagens }
        : { nome: bmGraph.nome, limiteMensagens: bmGraph.limiteMensagens }),
      ultimaSincronizacaoEm: agora,
      sincronizacaoSolicitadaEm: null,
      erroSincronizacao: null,
      atualizadoEm: agora,
    });
  }

  /** WABAs da BM que o token permite e a organização ainda não tem; a recusa não para o resto. */
  private async incluirWabasNovas(bm: BmMeta, token: string): Promise<void> {
    const inspecao = await lerMetaSePermitido(() => this.graph.inspecionarToken(token));
    // `null` são todas as WABAs; sem a permissão, ou com token inválido, nenhuma.
    const permitidas = inspecao?.valido === true ? inspecao.permissoes.get(PERMISSAO_WABAS) : [];
    if (permitidas === undefined || permitidas?.length === 0) return;
    for (const origem of ['PROPRIA', 'CLIENTE'] as const) {
      const lidas = await lerMetaSePermitido(() =>
        this.graph.listarWabasDaBm(token, bm.metaBmId, origem),
      );
      for (const lida of lidas ?? []) {
        if (permitidas === null || permitidas.includes(lida.id)) {
          await this.incluirSeNova(bm, token, lida);
        }
      }
    }
  }

  private async incluirSeNova(bm: BmMeta, token: string, lida: WabaGraph): Promise<void> {
    const jaExiste = (await this.wabas.buscarPorMetaId(bm.organizacaoId, lida.id)) !== null;
    if (jaExiste) return;
    // Uma WABA que o token não lê faria a BM inteira exigir reautorização (RF11).
    const numeros = await lerMetaSePermitido(() => this.graph.listarNumeros(token, lida.id));
    if (numeros === null) return;
    await this.transacao.emTransacao(async () => {
      // BM desconectada ou conectada de novo durante a leitura: vale a escolha nova.
      const atual = await this.bms.buscarPorId(bm.id);
      if (atual?.tokenCifrado !== bm.tokenCifrado) return;
      await this.wabas.salvar(
        montarWaba(bm, lida, null, () => this.geradorId.gerar(), this.relogio.agora()),
      );
    });
  }

  /** Falso se a Meta recusou: a próxima sincronização tenta de novo. */
  private async assinarWebhooks(token: string, metaWabaId: string): Promise<boolean> {
    const resposta = await lerMetaSePermitido(async () => {
      await this.graph.assinarWebhooks(token, metaWabaId);
      return true;
    });
    return resposta ?? false;
  }
}
