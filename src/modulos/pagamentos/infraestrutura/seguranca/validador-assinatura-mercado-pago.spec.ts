import { createHmac } from 'node:crypto';
import { describe, expect, it } from '@jest/globals';
import { ValidadorAssinaturaMercadoPagoCripto } from './validador-assinatura-mercado-pago.cripto';

const SEGREDO = 'segredo-de-teste';
const MANIFESTO = 'id:ord01;request-id:req-1;ts:1704908010;';
const assinar = (segredo: string, manifesto: string): string =>
  createHmac('sha256', segredo).update(manifesto).digest('hex');

describe('ValidadorAssinaturaMercadoPagoCripto', () => {
  const validador = new ValidadorAssinaturaMercadoPagoCripto(SEGREDO);

  it('confere a assinatura certa do manifesto', () => {
    expect(validador.confere(MANIFESTO, assinar(SEGREDO, MANIFESTO))).toBe(true);
  });

  it('recusa segredo errado, manifesto alterado ou tamanho diferente', () => {
    expect(validador.confere(MANIFESTO, assinar('outro', MANIFESTO))).toBe(false);
    expect(validador.confere(`${MANIFESTO}x`, assinar(SEGREDO, MANIFESTO))).toBe(false);
    expect(validador.confere(MANIFESTO, 'abcd')).toBe(false);
  });

  it('sem segredo configurado nada confere', () => {
    expect(
      new ValidadorAssinaturaMercadoPagoCripto(undefined).confere(
        MANIFESTO,
        assinar(SEGREDO, MANIFESTO),
      ),
    ).toBe(false);
  });
});
