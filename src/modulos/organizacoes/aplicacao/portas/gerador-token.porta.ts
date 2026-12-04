export const GERADOR_TOKEN_CONVITE = Symbol('GERADOR_TOKEN_CONVITE');

export interface TokenConvite {
  /** 32 bytes aleatórios em base64url (43 caracteres): vai só no link do e-mail. */
  token: string;
  /** SHA-256 em hexadecimal: o que se guarda (RNF04). */
  hash: string;
}

export interface GeradorTokenPorta {
  gerar(): TokenConvite;
  hash(token: string): string;
}
