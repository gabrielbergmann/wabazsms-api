import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { BmMeta } from '../../dominio/conta-meta';
import { FalhaMeta } from '../../dominio/falha-meta';
import { traduzirFalhaMeta } from '../../dominio/tradutor-erro-meta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { META_GRAPH, type BmGraph, type MetaGraphPorta } from '../portas/meta-graph.porta';
import {
  NUMERO_WABA_REPOSITORIO,
  type NumeroWabaRepositorio,
} from '../portas/numero-waba.repositorio';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { MarcarBmExigeReautorizacaoCasoDeUso } from './marcar-bm-exige-reautorizacao.caso-de-uso';
import { contextoToken } from './visoes-meta';

export type ResultadoSincronizacao = 'SINCRONIZADA' | 'IGNORADA' | 'REAUTORIZACAO';

const ERRO_TRANSITORIO = 'A Meta não respondeu na última sincronização. Tentaremos de novo.';
const ERRO_RECUSA = 'A Meta recusou a consulta desta BM. Tente sincronizar de novo mais tarde.';

/**
 * Sincroniza uma BM (RF07, RF09): BM, depois cada WABA e os números dela, numa transação por
 * WABA (até 3 chamadas por WABA, RNF05). Erro de token marca a BM (RF11); outro erro grava a
 * mensagem simples e é relançado para a retentativa da fila. A leitura da BM é opcional: o app
 * não pede `business_management`, e a recusa dela não impede ler as WABAs e os números.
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
    private readonly marcarReautorizacao: MarcarBmExigeReautorizacaoCasoDeUso,
  ) {}

  async executar(entrada: { bmId: string }): Promise<ResultadoSincronizacao> {
    const bm = await this.bms.buscarPorId(entrada.bmId);
    if (bm?.status !== 'CONECTADA') return 'IGNORADA';
    try {
      await this.sincronizar(bm);
      return 'SINCRONIZADA';
    } catch (erro) {
      if (!(erro instanceof FalhaMeta)) throw erro;
      const traduzida = traduzirFalhaMeta(erro, 'GESTAO');
      if (traduzida.classe === 'REAUTORIZACAO') {
        await this.bms.atualizar(bm.id, { sincronizacaoSolicitadaEm: null });
        await this.marcarReautorizacao.executar({ bmId: bm.id, motivo: traduzida.motivo });
        return 'REAUTORIZACAO';
      }
      const agora = this.relogio.agora();
      await this.bms.atualizar(bm.id, {
        erroSincronizacao: traduzida.classe === 'TRANSITORIA' ? ERRO_TRANSITORIO : ERRO_RECUSA,
        sincronizacaoSolicitadaEm: null,
        atualizadoEm: agora,
      });
      throw erro;
    }
  }

  private async sincronizar(bm: BmMeta): Promise<void> {
    const token = this.cifrador.decifrar(bm.tokenCifrado, contextoToken(bm.id));
    const bmGraph = await this.lerBmSePermitido(token, bm.metaBmId);
    let limiteDasWabas: string | null = null;
    for (const waba of await this.wabas.listarDaBm(bm.id)) {
      const wabaGraph = await this.graph.lerWaba(token, waba.metaWabaId);
      const numeros = await this.graph.listarNumeros(token, waba.metaWabaId);
      limiteDasWabas ??= wabaGraph.limiteMensagens;
      const agora = this.relogio.agora();
      await this.transacao.emTransacao(async () => {
        await this.wabas.atualizar(waba.id, {
          nome: wabaGraph.nome,
          saude: wabaGraph.saude,
          limiteMensagens: wabaGraph.limiteMensagens,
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

  /**
   * `null` quando a Meta recusa a leitura da BM: o nome gravado fica e o limite, que é o mesmo
   * da BM, vem da WABA. Token inválido e falha transitória continuam subindo (RF11, RF21).
   */
  private async lerBmSePermitido(token: string, metaBmId: string): Promise<BmGraph | null> {
    try {
      return await this.graph.lerBm(token, metaBmId);
    } catch (erro) {
      if (!(erro instanceof FalhaMeta)) throw erro;
      const traduzida = traduzirFalhaMeta(erro, 'GESTAO');
      const recusada =
        traduzida.classe === 'PERMANENTE' ||
        (traduzida.classe === 'REAUTORIZACAO' && traduzida.motivo === 'PERMISSAO_REMOVIDA');
      if (!recusada) throw erro;
      return null;
    }
  }
}
