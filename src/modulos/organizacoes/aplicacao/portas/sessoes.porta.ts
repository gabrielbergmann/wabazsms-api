export const SESSOES_PORTA = Symbol('SESSOES_PORTA');

/** Sessões do usuário, pelo módulo identidade (spec 002). */
export interface SessoesPorta {
  /** Derruba na hora todas as sessões do usuário (RF-AUT-12). */
  encerrarTodasDoUsuario(usuarioId: string): Promise<void>;
}
