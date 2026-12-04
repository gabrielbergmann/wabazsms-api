import { Inject, Injectable } from '@nestjs/common';
import type { Lancamento, TipoLancamento } from '../../dominio/lancamento.entidade';
import { periodoDoExtrato } from '../../dominio/periodo-extrato';
import {
  type FiltroLancamentos,
  LANCAMENTO_REPOSITORIO,
  type LancamentoRepositorio,
} from '../portas/lancamento.repositorio';

export interface FiltroExtrato {
  organizacaoId: string;
  tipos?: readonly TipoLancamento[];
  /** `AAAA-MM-DD`, dia de São Paulo, inclusivo. */
  de?: string;
  ate?: string;
}

export interface PaginaExtrato {
  itens: Lancamento[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** Filtro do repositório a partir do filtro da tela (RF14). */
export function filtroDoExtrato(filtro: FiltroExtrato): FiltroLancamentos {
  const periodo = periodoDoExtrato(filtro.de, filtro.ate);
  return {
    organizacaoId: filtro.organizacaoId,
    tipos: filtro.tipos ?? [],
    inicio: periodo.inicio,
    fim: periodo.fim,
  };
}

/** Extrato paginado da organização ativa, do mais novo para o mais antigo (RF14). */
@Injectable()
export class ListarLancamentosCasoDeUso {
  constructor(
    @Inject(LANCAMENTO_REPOSITORIO) private readonly lancamentos: LancamentoRepositorio,
  ) {}

  async executar(
    entrada: FiltroExtrato & { pagina: number; tamanho: number },
  ): Promise<PaginaExtrato> {
    const { itens, total } = await this.lancamentos.listar(
      filtroDoExtrato(entrada),
      entrada.pagina,
      entrada.tamanho,
    );
    return { itens, total, pagina: entrada.pagina, tamanho: entrada.tamanho };
  }
}
