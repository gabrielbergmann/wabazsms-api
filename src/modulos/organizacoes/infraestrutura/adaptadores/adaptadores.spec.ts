import { describe, expect, it } from '@jest/globals';
import { formatarValidade } from './email-convite.adaptador';
import { GeradorTokenConviteNode } from './gerador-token-convite.node';

describe('adaptadores de organizacoes', () => {
  it('gera token base64url de 43 caracteres e guarda só o SHA-256', () => {
    const gerador = new GeradorTokenConviteNode();
    const { token, hash } = gerador.gerar();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(gerador.hash(token)).toBe(hash);
    expect(gerador.gerar().token).not.toBe(token);
  });

  it('formata a validade no horário de Brasília', () => {
    expect(formatarValidade(new Date('2026-12-10T12:00:00.000Z'))).toBe(
      '10/12/2026 às 09:00 (horário de Brasília)',
    );
  });
});
