import { createHmac } from 'node:crypto';
import { describe, expect, it } from '@jest/globals';
import { decimalParaMicro } from '../persistencia/decimal';
import { AssinaturaChipSmsCripto } from './assinatura-chipsms.cripto';
import { TokenWebhookCripto } from './token-webhook.cripto';

describe('criptografia dos webhooks', () => {
  it('confere a assinatura HMAC-SHA256 de timestamp.corpo', () => {
    const corpo = Buffer.from('{"event":"sms.received"}');
    const assinatura = `sha256=${createHmac('sha256', 'segredo').update(`1700000000.${corpo.toString()}`).digest('hex')}`;
    const cripto = new AssinaturaChipSmsCripto();
    const dados = { corpoBruto: corpo, timestamp: '1700000000', assinatura, segredo: 'segredo' };
    expect(cripto.confere(dados)).toBe(true);
    expect(cripto.confere({ ...dados, segredo: 'outro' })).toBe(false);
    expect(cripto.confere({ ...dados, timestamp: '1700000001' })).toBe(false);
    expect(cripto.confere({ ...dados, assinatura: 'sha256=abc' })).toBe(false);
  });

  it('gera token de 43 caracteres e confere só pelo hash', () => {
    const cripto = new TokenWebhookCripto();
    const { token, hash } = cripto.gerar();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(cripto.confere(token, hash)).toBe(true);
    expect(cripto.confere(`${token}x`, hash)).toBe(false);
    expect(cripto.confere(token, 'abcd')).toBe(false);
  });

  it('decimal do banco em micro-unidades', () => {
    expect(decimalParaMicro('5.432100')).toBe(5_432_100n);
    expect(decimalParaMicro('5.4')).toBe(5_400_000n);
    expect(decimalParaMicro('7')).toBe(7_000_000n);
  });
});
