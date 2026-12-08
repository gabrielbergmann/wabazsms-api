export const CONTADOR_FALHAS_AUTENTICACAO = Symbol('CONTADOR_FALHAS_AUTENTICACAO');

/**
 * Autenticações recusadas por IP e por minuto (RF10, `limite:apiPublicaFalhas:<ip>`).
 * Consultado antes do banco; só a falha conta.
 */
export interface ContadorFalhasAutenticacaoPorta {
  /** Segundos até a janela reiniciar se o IP já passou do limite; `null` se pode tentar. */
  bloqueado(ip: string): Promise<number | null>;
  registrarFalha(ip: string): Promise<void>;
}
