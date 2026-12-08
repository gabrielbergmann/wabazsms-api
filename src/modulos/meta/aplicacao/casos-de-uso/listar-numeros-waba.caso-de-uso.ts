import { Inject, Injectable } from '@nestjs/common';
import type { NumeroWaba } from '../../dominio/conta-meta';
import { MetaErros } from '../../dominio/meta.erros';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import {
  NUMERO_WABA_REPOSITORIO,
  type NumeroWabaRepositorio,
} from '../portas/numero-waba.repositorio';
import { WABA_META_REPOSITORIO, type WabaMetaRepositorio } from '../portas/waba-meta.repositorio';

/** Números sincronizados de uma WABA da organização ativa (RF10). */
@Injectable()
export class ListarNumerosWabaCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(WABA_META_REPOSITORIO) private readonly wabas: WabaMetaRepositorio,
    @Inject(NUMERO_WABA_REPOSITORIO) private readonly numeros: NumeroWabaRepositorio,
  ) {}

  async executar(entrada: { organizacaoId: string; wabaId: string }): Promise<NumeroWaba[]> {
    exigirMetaHabilitada(this.opcoes);
    const waba = await this.wabas.buscarDaOrganizacao(entrada.organizacaoId, entrada.wabaId);
    if (waba === null) throw MetaErros.wabaNaoEncontrada(entrada.wabaId);
    return this.numeros.listarDaWaba(waba.id);
  }
}
