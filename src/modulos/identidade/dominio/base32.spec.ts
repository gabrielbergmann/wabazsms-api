import { describe, expect, it } from '@jest/globals';
import { codificarBase32, decodificarBase32 } from './base32';

const texto = (valor: string): Uint8Array => new TextEncoder().encode(valor);

// Vetores da RFC 4648, seção 10 (sem o `=` de preenchimento).
const VETORES: readonly [string, string][] = [
  ['', ''],
  ['f', 'MY'],
  ['fo', 'MZXQ'],
  ['foo', 'MZXW6'],
  ['foob', 'MZXW6YQ'],
  ['fooba', 'MZXW6YTB'],
  ['foobar', 'MZXW6YTBOI'],
];

describe('base32 (RFC 4648)', () => {
  it.each(VETORES)('codifica %j como %s', (entrada, esperado) => {
    expect(codificarBase32(texto(entrada))).toBe(esperado);
  });

  it.each(VETORES)('decodifica de volta %j', (entrada, codificado) => {
    expect(decodificarBase32(codificado)).toEqual(texto(entrada));
  });

  it('decodifica com preenchimento e minusculas', () => {
    expect(decodificarBase32('mzxw6ytboi======')).toEqual(texto('foobar'));
  });

  it('recusa caractere fora do alfabeto', () => {
    expect(decodificarBase32('MZXW1')).toBeNull();
  });

  it('ida e volta com 20 bytes aleatorios (segredo TOTP)', () => {
    const bytes = Uint8Array.from({ length: 20 }, (_, indice) => (indice * 37 + 11) & 0xff);
    const codificado = codificarBase32(bytes);
    expect(codificado).toHaveLength(32);
    expect(decodificarBase32(codificado)).toEqual(bytes);
  });
});
