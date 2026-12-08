import { Inject, Injectable } from '@nestjs/common';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { type BmVisao, bmVisao } from './visoes-meta';

/** BMs da organização ativa, sem token (RF10). */
@Injectable()
export class ListarBmsCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
  ) {}

  async executar(entrada: { organizacaoId: string }): Promise<BmVisao[]> {
    exigirMetaHabilitada(this.opcoes);
    const bms = await this.bms.listarDaOrganizacao(entrada.organizacaoId);
    return bms.map(bmVisao);
  }
}
