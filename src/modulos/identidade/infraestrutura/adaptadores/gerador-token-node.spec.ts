import { createHash } from 'node:crypto';
import { describe, expect, it } from '@jest/globals';
import { GeradorTokenNode } from './gerador-token-node';

describe('GeradorTokenNode', () => {
  const gerador = new GeradorTokenNode();

  it('gera 32 bytes em base64url e guarda o SHA-256 em hexadecimal', () => {
    const { token, hash } = gerador.gerar();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(gerador.gerar().token).not.toBe(token);
  });

  it('gera bytes aleatórios do tamanho pedido', () => {
    expect(gerador.bytesAleatorios(20)).toHaveLength(20);
  });
});
