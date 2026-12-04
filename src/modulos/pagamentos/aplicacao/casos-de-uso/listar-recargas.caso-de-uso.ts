import { Inject, Injectable } from '@nestjs/common';
import type { Recarga } from '../../dominio/recarga.entidade';
import {
  type FiltroRecargas,
  RECARGA_REPOSITORIO,
  type RecargaRepositorio,
} from '../portas/recarga.repositorio';

export interface PaginaRecargas {
  itens: Recarga[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** RF29: recargas paginadas, mais novas primeiro; organização nula na 010. */
@Injectable()
export class ListarRecargasCasoDeUso {
  constructor(@Inject(RECARGA_REPOSITORIO) private readonly recargas: RecargaRepositorio) {}

  async executar(filtro: FiltroRecargas): Promise<PaginaRecargas> {
    const { itens, total } = await this.recargas.listar(filtro);
    return { itens, total, pagina: filtro.pagina, tamanho: filtro.tamanho };
  }
}
