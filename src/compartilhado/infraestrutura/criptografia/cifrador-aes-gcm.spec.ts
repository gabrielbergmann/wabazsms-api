import { describe, expect, it } from '@jest/globals';
import { randomBytes } from 'node:crypto';
import { ErroDominio } from '../../dominio/erro-dominio';
import { CifradorAesGcm } from './cifrador-aes-gcm';

const chave = randomBytes(32).toString('base64');

describe('CifradorAesGcm', () => {
  it('cifra e decifra ida e volta, com IV novo a cada cifragem', () => {
    const cifrador = new CifradorAesGcm(chave, 1);
    const a = cifrador.cifrar('token-da-meta');
    const b = cifrador.cifrar('token-da-meta');
    expect(a).not.toBe(b);
    expect(a.startsWith('v1.')).toBe(true);
    expect(a).not.toContain('token-da-meta');
    expect(cifrador.decifrar(a)).toBe('token-da-meta');
  });

  it('amarra o segredo ao contexto', () => {
    const cifrador = new CifradorAesGcm(chave, 1);
    const cifrado = cifrador.cifrar('segredo', 'meta-token:bm-1');
    expect(cifrador.decifrar(cifrado, 'meta-token:bm-1')).toBe('segredo');
    expect(() => cifrador.decifrar(cifrado, 'meta-token:bm-2')).toThrow(ErroDominio);
    expect(() => cifrador.decifrar(cifrado)).toThrow(ErroDominio);
  });

  it('falha com dado adulterado, outra chave, versao desconhecida ou formato invalido', () => {
    const cifrador = new CifradorAesGcm(chave, 1);
    const cifrado = cifrador.cifrar('segredo');
    const partes = cifrado.split('.');
    const dados = Buffer.from(partes[3] ?? '', 'base64url');
    dados[0] = (dados[0] ?? 0) ^ 0xff;
    const adulterado = [partes[0], partes[1], partes[2], dados.toString('base64url')].join('.');

    expect(() => cifrador.decifrar(adulterado)).toThrow(ErroDominio);
    expect(() =>
      new CifradorAesGcm(randomBytes(32).toString('base64'), 1).decifrar(cifrado),
    ).toThrow(ErroDominio);
    expect(() => new CifradorAesGcm(chave, 2).decifrar(cifrado)).toThrow(ErroDominio);
    expect(() => cifrador.decifrar('sem-pontos')).toThrow(ErroDominio);
  });

  it('recusa chave mestra com tamanho diferente de 32 bytes', () => {
    expect(() => new CifradorAesGcm(randomBytes(16).toString('base64'), 1)).toThrow(
      'A chave mestra precisa ter 32 bytes.',
    );
  });
});
