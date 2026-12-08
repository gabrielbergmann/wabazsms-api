import { Inject, Injectable } from '@nestjs/common';
import { exigirMetaHabilitada, OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import {
  ATIVACAO_WABA_REPOSITORIO,
  type AtivacaoWabaRepositorio,
  type FiltroAtivacoes,
} from '../portas/ativacao-waba.repositorio';
import { type AtivacaoVisao, ativacaoVisao } from './visoes-meta';

export interface PaginaAtivacoes {
  itens: AtivacaoVisao[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** Ativações da organização ativa, da mais nova para a mais antiga; filtros por pedido e status. */
@Injectable()
export class ListarAtivacoesWabaCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(ATIVACAO_WABA_REPOSITORIO) private readonly ativacoes: AtivacaoWabaRepositorio,
  ) {}

  async executar(filtro: FiltroAtivacoes): Promise<PaginaAtivacoes> {
    exigirMetaHabilitada(this.opcoes);
    const { itens, total } = await this.ativacoes.listar(filtro);
    return {
      itens: itens.map(ativacaoVisao),
      total,
      pagina: filtro.pagina,
      tamanho: filtro.tamanho,
    };
  }
}
