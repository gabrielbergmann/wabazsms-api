export const SEGREDOS_INTEGRACOES = Symbol('SEGREDOS_INTEGRACOES');

/**
 * Geração e verificação de segredos (ADR-002 da spec 009), com `node:crypto` na
 * infraestrutura. Nenhum método registra o segredo em log.
 */
export interface SegredosIntegracoesPorta {
  /** 6 bytes aleatórios em 12 hex minúsculos. */
  gerarPrefixoChave(): string;
  /** 32 bytes aleatórios em base64url (43 caracteres). */
  gerarSegredoChave(): string;
  /** SHA-256 hex do segredo da chave. */
  hashSegredoChave(segredo: string): string;
  /** Compara o SHA-256 do segredo com o hash guardado em tempo constante. */
  segredoConfere(segredo: string, hashGuardado: string): boolean;
  /** `whsec_` + 32 bytes aleatórios em base64url. */
  gerarSegredoWebhook(): string;
}
