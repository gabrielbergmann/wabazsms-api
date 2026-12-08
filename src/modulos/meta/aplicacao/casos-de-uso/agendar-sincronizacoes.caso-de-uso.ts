import { Inject, Injectable } from '@nestjs/common';
import { AGENDADOR_META, type AgendadorMetaPorta } from '../portas/agendador-meta.porta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';

/** Rotina periódica (RF07, DP-22): um job `sincronizar-bm` por BM conectada. */
@Injectable()
export class AgendarSincronizacoesCasoDeUso {
  constructor(
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(AGENDADOR_META) private readonly agendador: AgendadorMetaPorta,
  ) {}

  async executar(): Promise<{ enfileiradas: number }> {
    const ids = await this.bms.listarConectadas();
    for (const id of ids) await this.agendador.sincronizarBm(id);
    return { enfileiradas: ids.length };
  }
}
