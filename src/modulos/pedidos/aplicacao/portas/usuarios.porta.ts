export const USUARIOS_PEDIDOS = Symbol('USUARIOS_PEDIDOS');

/** Nomes de quem criou os pedidos (identidade, spec 002). */
export interface UsuariosPedidosPorta {
  nomes(ids: readonly string[]): Promise<Map<string, string>>;
}
