export const SEGREDOS_EXTENSAO = Symbol('SEGREDOS_EXTENSAO');

export interface SegredosExtensaoPorta {
  /** Código de 256 bits aleatórios em base64url e o hash que pode ser guardado (RNF01). */
  gerarCodigo(): { codigo: string; hash: string };
  hash(codigo: string): string;
  /** PKCE `S256`: `BASE64URL(SHA-256(verificador)) === desafio`, em tempo constante. */
  verificadorConfere(verificador: string, desafio: string): boolean;
}
