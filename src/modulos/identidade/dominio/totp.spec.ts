import { describe, expect, it } from '@jest/globals';
import { hmacSha1Real } from '../../../../test/falsos/identidade';
import { montarUriOtpauth, Totp, type HmacSha1 } from './totp';

// O domínio não importa `node:crypto`; o teste usa o adaptador real de HMAC-SHA1.
const hmac: HmacSha1 = hmacSha1Real;
const totp = new Totp(hmac);
// Segredo SHA1 do apêndice B da RFC 6238.
const SEGREDO = new TextEncoder().encode('12345678901234567890');
const emSegundos = (segundos: number): Date => new Date(segundos * 1000);

describe('Totp (RFC 6238, HMAC-SHA1)', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('vetor da RFC em T=%d gera %s (8 digitos) e o final em 6', (segundos, esperado) => {
    const passo = totp.passoDe(emSegundos(segundos));
    expect(totp.gerar(SEGREDO, passo, 8)).toBe(esperado);
    expect(totp.gerar(SEGREDO, passo)).toBe(esperado.slice(2));
  });

  it('aceita o passo atual e os vizinhos (+-1), devolvendo o passo aceito', () => {
    const agora = emSegundos(1234567890);
    const atual = totp.passoDe(agora);
    expect(totp.verificar(SEGREDO, totp.gerar(SEGREDO, atual), agora, null)).toBe(atual);
    expect(totp.verificar(SEGREDO, totp.gerar(SEGREDO, atual - 1n), agora, null)).toBe(atual - 1n);
    expect(totp.verificar(SEGREDO, totp.gerar(SEGREDO, atual + 1n), agora, null)).toBe(atual + 1n);
    expect(totp.verificar(SEGREDO, totp.gerar(SEGREDO, atual + 2n), agora, null)).toBeNull();
  });

  it('recusa reuso: passo menor ou igual ao ultimo aceito', () => {
    const agora = emSegundos(1234567890);
    const atual = totp.passoDe(agora);
    const codigo = totp.gerar(SEGREDO, atual);
    expect(totp.verificar(SEGREDO, codigo, agora, atual)).toBeNull();
    expect(totp.verificar(SEGREDO, totp.gerar(SEGREDO, atual + 1n), agora, atual)).toBe(atual + 1n);
  });

  it('recusa formato invalido e codigo errado', () => {
    const agora = emSegundos(1234567890);
    expect(totp.verificar(SEGREDO, '12345', agora, null)).toBeNull();
    expect(totp.verificar(SEGREDO, 'abcdef', agora, null)).toBeNull();
    const certo = totp.gerar(SEGREDO, totp.passoDe(agora));
    const errado = certo === '000000' ? '000001' : '000000';
    expect(totp.verificar(SEGREDO, errado, agora, null)).toBeNull();
  });

  it('monta a URI otpauth com emissor, conta e parametros', () => {
    const uri = montarUriOtpauth('WabazSMS', 'maria@exemplo.com', 'JBSWY3DPEHPK3PXP');
    expect(uri).toBe(
      'otpauth://totp/WabazSMS:maria%40exemplo.com?secret=JBSWY3DPEHPK3PXP&issuer=WabazSMS&algorithm=SHA1&digits=6&period=30',
    );
  });

  it('HMAC curto demais (defensivo) vira zeros, sem lançar', () => {
    const vazio = new Totp({ calcular: () => new Uint8Array(0) });
    const agora = emSegundos(1234567890);
    expect(vazio.gerar(SEGREDO, 1n)).toBe('000000');
    expect(vazio.verificar(SEGREDO, '000000', agora, null)).toBe(vazio.passoDe(agora) - 1n);
  });
});
