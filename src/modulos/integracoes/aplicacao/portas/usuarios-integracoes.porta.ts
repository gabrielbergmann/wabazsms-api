export const USUARIOS_INTEGRACOES = Symbol('USUARIOS_INTEGRACOES');

/** Nomes dos usuários (002) para o `criadaPor` da listagem de chaves (RF02). */
export interface UsuariosIntegracoesPorta {
  nomes(ids: readonly string[]): Promise<Map<string, string>>;
}
