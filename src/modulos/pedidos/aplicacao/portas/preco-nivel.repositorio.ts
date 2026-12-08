import type { NivelPedido } from '../../dominio/nivel';
import type { PrecoNivel } from '../../dominio/preco-nivel';

export const PRECO_NIVEL_REPOSITORIO = Symbol('PRECO_NIVEL_REPOSITORIO');

export interface PrecoNivelRepositorio {
  /** Níveis com linha gravada (nível sem linha = sem preço). */
  listar(): Promise<PrecoNivel[]>;
  buscar(nivel: NivelPedido): Promise<PrecoNivel | null>;
  salvar(preco: PrecoNivel): Promise<void>;
}
