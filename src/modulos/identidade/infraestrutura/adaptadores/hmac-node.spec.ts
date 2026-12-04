import { describe, expect, it } from '@jest/globals';
import { HmacNode } from './hmac-node';

describe('HmacNode', () => {
  it('calcula HMAC-SHA1 (RFC 2202, caso 2)', () => {
    const resultado = new HmacNode().calcular(
      new TextEncoder().encode('Jefe'),
      new TextEncoder().encode('what do ya want for nothing?'),
    );
    expect(Buffer.from(resultado).toString('hex')).toBe('effcdf6ae5eb2fa2d27416d5f184df9c259a7c79');
  });
});
