export const CONVITES = Symbol('CONVITES');

export interface AceiteConvite {
  token: string;
  usuarioId: string;
  /** E-mail da conta que aceita (em minúsculas). */
  email: string;
  ip?: string;
  rastreio?: string;
}

/**
 * Convites de organização, pelo módulo organizacoes (spec 003, ADR-003). Erros vêm como
 * `ErroDominio` do módulo dono (`ORGANIZACAO_CONVITE_*`).
 */
export interface ConvitesPorta {
  /** Convite vigente do token e do mesmo e-mail; nada é gravado (RF23, antes do cadastro). */
  validarParaCadastro(token: string, email: string): Promise<{ organizacaoId: string }>;
  /** Membro + convite `ACEITO` + auditoria, na transação de quem chama (RF23). */
  aceitarNoCadastro(aceite: AceiteConvite): Promise<{ organizacaoId: string }>;
  /** Aceite por usuário autenticado, em transação própria (RF22). */
  aceitar(aceite: Omit<AceiteConvite, 'email'>): Promise<{ organizacaoId: string }>;
}
