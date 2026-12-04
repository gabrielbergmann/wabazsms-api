import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { CotacaoDolar } from './cotacao-dolar';

describe('CotacaoDolar', () => {
  it('lê texto com até 6 casas e formata com 6', () => {
    const cotacao = CotacaoDolar.deTexto('5.4321', '2026-12-02', 'REGISTRADA');
    expect(cotacao.micro).toBe(5_432_100n);
    expect(cotacao.formatar()).toBe('5.432100');
    expect(cotacao.dataTexto()).toBe('2026-12-02');
    expect(cotacao.origem).toBe('REGISTRADA');
    expect(CotacaoDolar.deTexto('20', '2026-12-02', 'AMBIENTE').formatar()).toBe('20.000000');
  });

  it.each([
    ['0.99', '2026-12-02'],
    ['20.000001', '2026-12-02'],
    ['5,43', '2026-12-02'],
    ['5.1234567', '2026-12-02'],
    ['5.43', '02/12/2026'],
    ['5.43', '2026-02-30'],
  ])('recusa %p em %p', (valor, data) => {
    expect(() => CotacaoDolar.deTexto(valor, data, 'REGISTRADA')).toThrow(
      'PROVEDORES_COTACAO_INVALIDA',
    );
  });

  it('converte dólar para reais arredondando para cima e real passa direto', () => {
    const cotacao = CotacaoDolar.deMicro(
      5_432_100n,
      new Date('2026-12-02T00:00:00.000Z'),
      'REGISTRADA',
    );
    expect(cotacao.converterParaReais(Dinheiro.deCentavos(100n, 'USD')).centavos).toBe(544n);
    expect(cotacao.converterParaReais(Dinheiro.deCentavos(0n, 'USD')).centavos).toBe(0n);
    const reais = Dinheiro.deCentavos(500n);
    expect(cotacao.converterParaReais(reais)).toBe(reais);
  });

  it('critério RF05: 165 centavos de dólar a 5,432100 = 897 centavos (⌈896,3⌉)', () => {
    const cotacao = CotacaoDolar.deTexto('5.432100', '2026-12-02', 'REGISTRADA');
    expect(cotacao.converterParaReais(Dinheiro.deCentavos(165n, 'USD')).centavos).toBe(897n);
  });

  it('converte reais para dólar arredondando para baixo e dólar passa direto', () => {
    const cotacao = CotacaoDolar.deMicro(5_000_000n, new Date(), 'REGISTRADA');
    const dolar = cotacao.converterReaisParaDolar(Dinheiro.deCentavos(1001n));
    expect(dolar.centavos).toBe(200n);
    expect(dolar.moeda).toBe('USD');
    expect(cotacao.converterReaisParaDolar(Dinheiro.deCentavos(-1001n)).centavos).toBe(-201n);
    const usd = Dinheiro.deCentavos(10n, 'USD');
    expect(cotacao.converterReaisParaDolar(usd)).toBe(usd);
  });

  it('avisa quando a cotação passou dos dias de aviso', () => {
    const cotacao = CotacaoDolar.deTexto('5.43', '2026-12-01', 'AMBIENTE');
    expect(cotacao.estaDesatualizada(new Date('2026-12-08T00:00:00.000Z'), 7)).toBe(false);
    expect(cotacao.estaDesatualizada(new Date('2026-12-08T00:00:01.000Z'), 7)).toBe(true);
  });
});
