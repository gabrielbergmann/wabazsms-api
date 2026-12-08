import { Inject, Injectable } from '@nestjs/common';
import { MetaErros } from '../../dominio/meta.erros';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { BM_META_REPOSITORIO, type BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import { type BmVisao, bmVisao, type WabaVisao, wabaVisao } from './visoes-meta';

/** Uma BM da organização ativa com as WABAs dela (RF10). Outra organização: 404. */
@Injectable()
export class ObterBmCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(BM_META_REPOSITORIO) private readonly bms: BmMetaRepositorio,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
  ) {}

  async executar(entrada: {
    organizacaoId: string;
    bmId: string;
  }): Promise<BmVisao & { wabas: WabaVisao[] }> {
    exigirMetaHabilitada(this.opcoes);
    const bm = await this.bms.buscarDaOrganizacao(entrada.organizacaoId, entrada.bmId);
    if (bm === null) throw MetaErros.bmNaoEncontrada(entrada.bmId);
    const wabas = await this.wabas.listarDaBm(bm.id);
    return { ...bmVisao(bm), wabas: wabas.map((waba) => wabaVisao(waba, bm.status)) };
  }
}
