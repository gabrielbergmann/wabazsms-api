export const USUARIOS_PAGAMENTOS = Symbol('USUARIOS_PAGAMENTOS');

/** E-mail do pagador para a cobrança (o e-mail de quem pede a recarga). */
export interface UsuariosPagamentosPorta {
  /** Usuário da sessão sempre existe; o adaptador falha se não achar. */
  emailDe(usuarioId: string): Promise<string>;
}
