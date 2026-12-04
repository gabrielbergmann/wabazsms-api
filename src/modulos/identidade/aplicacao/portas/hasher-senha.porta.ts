export const HASHER_SENHA = Symbol('HASHER_SENHA');

/** argon2id no formato PHC (ADR-005 da spec 002). Também serve aos códigos de recuperação. */
export interface HasherSenhaPorta {
  gerar(texto: string): Promise<string>;
  verificar(hash: string, texto: string): Promise<boolean>;
  /** `true` se o hash foi gerado com parâmetros diferentes dos atuais. */
  precisaRehash(hash: string): boolean;
}
