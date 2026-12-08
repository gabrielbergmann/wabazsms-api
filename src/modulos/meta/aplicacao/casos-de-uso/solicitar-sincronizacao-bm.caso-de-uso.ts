import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { MetaErros } from '../../dominio/meta.erros';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { AGENDADOR_META, type AgendadorMetaPorta } from '../portas/agendador-meta.porta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';

/** Pedido pendente mais antigo que isto conta como perdido e pode ser refeito. */
export const PENDENCIA_SINCRONIZACAO_MAXIMA_MS = 10 * 60_000;

/**
 * Sincronização sob demanda (RF08): sempre 202; só enfileira se não houver uma pendente e a
 * última tiver terminado há mais de `META_SINCRONIZACAO_INTERVALO_MINIMO_MS`.
 */
@Injectable()
export class SolicitarSincronizacaoBmCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(AGENDADOR_META) private readonly agendador: AgendadorMetaPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: {
    organizacaoId: string;
    bmId: string;
  }): Promise<{ sincronizacaoSolicitadaEm: Date; enfileirada: boolean }> {
    exigirMetaHabilitada(this.opcoes);
    const bm = await this.bms.buscarDaOrganizacao(entrada.organizacaoId, entrada.bmId);
    if (bm === null) throw MetaErros.bmNaoEncontrada(entrada.bmId);
    // A sincronização ignora BM sem acesso: a pendência ficaria marcada sem rodar.
    if (bm.status !== 'CONECTADA') throw MetaErros.bmExigeReautorizacao(bm.id);
    const agora = this.relogio.agora();
    const desde = (data: Date): number => agora.getTime() - data.getTime();
    if (
      bm.sincronizacaoSolicitadaEm !== null &&
      desde(bm.sincronizacaoSolicitadaEm) < PENDENCIA_SINCRONIZACAO_MAXIMA_MS
    ) {
      return { sincronizacaoSolicitadaEm: bm.sincronizacaoSolicitadaEm, enfileirada: false };
    }
    if (
      bm.ultimaSincronizacaoEm !== null &&
      desde(bm.ultimaSincronizacaoEm) < this.opcoes.sincronizacaoIntervaloMinimoMs
    ) {
      return { sincronizacaoSolicitadaEm: bm.ultimaSincronizacaoEm, enfileirada: false };
    }
    await this.bms.atualizar(bm.id, { sincronizacaoSolicitadaEm: agora, atualizadoEm: agora });
    await this.agendador.sincronizarBm(bm.id);
    return { sincronizacaoSolicitadaEm: agora, enfileirada: true };
  }
}
