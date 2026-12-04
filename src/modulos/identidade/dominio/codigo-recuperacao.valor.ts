import { codificarBase32 } from './base32';

export const QUANTIDADE_CODIGOS_RECUPERACAO = 10;
/** 7 bytes aleatórios rendem 56 bits; usamos os 10 primeiros caracteres base32 (50 bits). */
export const BYTES_POR_CODIGO_RECUPERACAO = 7;

const FORMATO = /^[A-Z2-7]{10}$/;

/** Código de recuperação da 2FA no formato `XXXXX-XXXXX` (base32, uso único). */
export const CodigoRecuperacao = {
  /** Monta o código a partir de bytes aleatórios. */
  deBytes(bytes: Uint8Array): string {
    const caracteres = codificarBase32(bytes).slice(0, 10);
    return `${caracteres.slice(0, 5)}-${caracteres.slice(5)}`;
  },

  /** Forma canônica (maiúsculas, com hífen) ou `null` se o formato não bate. */
  normalizar(texto: string): string | null {
    const limpo = texto.toUpperCase().replace(/[\s-]/g, '');
    if (!FORMATO.test(limpo)) return null;
    return `${limpo.slice(0, 5)}-${limpo.slice(5)}`;
  },
};
