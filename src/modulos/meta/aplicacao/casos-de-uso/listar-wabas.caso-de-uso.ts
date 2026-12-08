import { Inject, Injectable } from '@nestjs/common';
import type { StatusBmMeta } from '../../dominio/conta-meta';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { type WabaVisao, wabaVisao } from './visoes-meta';

/** WABAs da organização ativa; `disponivelParaAtivacao` filtra as que aceitam ativação (RF10). */
@Injectable()
export class ListarWabasCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
  ) {}

  async executar(entrada: {
    organizacaoId: string;
    disponivelParaAtivacao?: boolean;
  }): Promise<WabaVisao[]> {
    exigirMetaHabilitada(this.opcoes);
    const [bms, wabas] = await Promise.all([
      this.bms.listarDaOrganizacao(entrada.organizacaoId),
      this.wabas.listarDaOrganizacao(entrada.organizacaoId),
    ]);
    const statusPorBm = new Map<string, StatusBmMeta>(bms.map((bm) => [bm.id, bm.status]));
    const visoes = wabas.map((waba) =>
      wabaVisao(waba, statusPorBm.get(waba.bmId) ?? 'EXIGE_REAUTORIZACAO'),
    );
    return entrada.disponivelParaAtivacao === true
      ? visoes.filter((waba) => waba.disponivelParaAtivacao)
      : visoes;
  }
}
