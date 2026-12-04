import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import type { Provedor } from '../../dominio/provedor.entidade';

export const PROVEDOR_REPOSITORIO = Symbol('PROVEDOR_REPOSITORIO');

export interface ProvedorRepositorio {
  listar(): Promise<Provedor[]>;
  buscarPorCodigo(codigo: CodigoProvedor): Promise<Provedor | null>;
  buscarPorId(id: string): Promise<Provedor | null>;
  /** Lê e bloqueia a linha até o fim da transação corrente (`FOR UPDATE`). */
  bloquearPorId(id: string): Promise<Provedor | null>;
  bloquearPorCodigo(codigo: CodigoProvedor): Promise<Provedor | null>;
  /** Insere ou atualiza pelo id. */
  salvar(provedor: Provedor): Promise<void>;
}
