export const GERADOR_TOKEN = Symbol('GERADOR_TOKEN');

export interface TokenGerado {
  /** 32 bytes aleatórios em base64url (43 caracteres): vai no cookie ou no link. */
  token: string;
  /** SHA-256 em hexadecimal: o que se guarda. */
  hash: string;
}

/** Tokens opacos de sessão, desafio e e-mail, e bytes aleatórios (segredo TOTP, códigos). */
export interface GeradorTokenPorta {
  gerar(): TokenGerado;
  hash(texto: string): string;
  bytesAleatorios(quantidade: number): Uint8Array;
}
