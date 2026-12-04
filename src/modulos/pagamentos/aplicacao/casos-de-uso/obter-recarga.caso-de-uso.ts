import { Inject, Injectable } from '@nestjs/common';
import { PagamentosErros } from '../../dominio/pagamentos.erros';
import type { Recarga } from '../../dominio/recarga.entidade';
import { RECARGA_REPOSITORIO, type RecargaRepositorio } from '../portas/recarga.repositorio';

/**
 * RF29: uma recarga pelo id. `organizacaoId` nulo só para o Super Admin (spec 010); de outra
 * organização responde como inexistente. Exportado para a 009.
 */
@Injectable()
export class ObterRecargaCasoDeUso {
  constructor(@Inject(RECARGA_REPOSITORIO) private readonly recargas: RecargaRepositorio) {}

  async executar(entrada: { id: string; organizacaoId: string | null }): Promise<Recarga> {
    const recarga = await this.recargas.buscarPorId(entrada.id);
    if (
      recarga === null ||
      (entrada.organizacaoId !== null && recarga.organizacaoId !== entrada.organizacaoId)
    ) {
      throw PagamentosErros.recargaNaoEncontrada();
    }
    return recarga;
  }
}
