import { Inject, Injectable } from '@nestjs/common';
import { NIVEIS_PEDIDO } from '../../dominio/nivel';
import type { PrecoNivel } from '../../dominio/preco-nivel';
import {
  PRECO_NIVEL_REPOSITORIO,
  type PrecoNivelRepositorio,
} from '../portas/preco-nivel.repositorio';

/**
 * Preço de cada nível, na ordem Bronze, Silver, Gold, com data e autor da última alteração
 * (spec 010, RF10). Nível sem linha gravada vem com preço e data nulos.
 */
export type PrecoNivelPlataforma =
  | PrecoNivel
  | { nivel: PrecoNivel['nivel']; preco: null; atualizadoPorUsuarioId: null; atualizadoEm: null };

@Injectable()
export class ListarPrecosNiveisCasoDeUso {
  constructor(@Inject(PRECO_NIVEL_REPOSITORIO) private readonly precos: PrecoNivelRepositorio) {}

  async executar(): Promise<PrecoNivelPlataforma[]> {
    const gravados = new Map((await this.precos.listar()).map((preco) => [preco.nivel, preco]));
    return NIVEIS_PEDIDO.map(
      (nivel) =>
        gravados.get(nivel) ?? {
          nivel,
          preco: null,
          atualizadoPorUsuarioId: null,
          atualizadoEm: null,
        },
    );
  }
}
