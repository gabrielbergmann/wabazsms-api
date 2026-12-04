import { describe, expect, it } from '@jest/globals';
import { Dinheiro, ErroInvarianteDinheiro } from './dinheiro';

describe('Dinheiro', () => {
  it('cria a partir de centavos bigint com moeda padrao BRL', () => {
    const valor = Dinheiro.deCentavos(1500n);
    expect(valor.centavos).toBe(1500n);
    expect(valor.moeda).toBe('BRL');
  });

  it('cria a partir de numero inteiro seguro e recusa fracao ou inteiro inseguro', () => {
    expect(Dinheiro.deCentavosNumero(900, 'USD').centavos).toBe(900n);
    expect(Dinheiro.deCentavosNumero(900).moeda).toBe('BRL');
    expect(() => Dinheiro.deCentavosNumero(9.5)).toThrow(ErroInvarianteDinheiro);
    expect(() => Dinheiro.deCentavosNumero(Number.MAX_SAFE_INTEGER + 1)).toThrow(
      ErroInvarianteDinheiro,
    );
  });

  it('soma, subtrai, multiplica e nega sem alterar o original', () => {
    const dez = Dinheiro.deCentavos(1000n);
    const tres = Dinheiro.deCentavos(300n);
    expect(dez.somar(tres).centavos).toBe(1300n);
    expect(dez.subtrair(tres).centavos).toBe(700n);
    expect(tres.multiplicarPor(3n).centavos).toBe(900n);
    expect(tres.negar().centavos).toBe(-300n);
    expect(dez.centavos).toBe(1000n);
  });

  it('recusa operacao entre moedas diferentes', () => {
    const real = Dinheiro.deCentavos(100n, 'BRL');
    const dolar = Dinheiro.deCentavos(100n, 'USD');
    expect(() => real.somar(dolar)).toThrow(ErroInvarianteDinheiro);
    expect(() => real.subtrair(dolar)).toThrow('operacao entre moedas diferentes: BRL e USD');
    expect(() => real.ehMenorQue(dolar)).toThrow(ErroInvarianteDinheiro);
    expect(() => real.ehMaiorQue(dolar)).toThrow(ErroInvarianteDinheiro);
  });

  it('compara valores', () => {
    const um = Dinheiro.deCentavos(100n);
    const dois = Dinheiro.deCentavos(200n);
    expect(um.ehMenorQue(dois)).toBe(true);
    expect(dois.ehMenorQue(um)).toBe(false);
    expect(dois.ehMaiorQue(um)).toBe(true);
    expect(um.ehMaiorQue(dois)).toBe(false);
    expect(um.ehIgualA(Dinheiro.deCentavos(100n))).toBe(true);
    expect(um.ehIgualA(dois)).toBe(false);
    expect(um.ehIgualA(Dinheiro.deCentavos(100n, 'USD'))).toBe(false);
  });

  it('informa sinal', () => {
    expect(Dinheiro.zero().ehZero()).toBe(true);
    expect(Dinheiro.zero('USD').moeda).toBe('USD');
    expect(Dinheiro.deCentavos(1n).ehPositivo()).toBe(true);
    expect(Dinheiro.deCentavos(-1n).ehNegativo()).toBe(true);
    expect(Dinheiro.deCentavos(1n).ehNegativo()).toBe(false);
    expect(Dinheiro.zero().ehPositivo()).toBe(false);
  });

  it('converte para numero JSON apenas quando o inteiro e seguro', () => {
    expect(Dinheiro.deCentavos(1999n).centavosComoNumero()).toBe(1999);
    expect(() =>
      Dinheiro.deCentavos(BigInt(Number.MAX_SAFE_INTEGER) + 1n).centavosComoNumero(),
    ).toThrow(ErroInvarianteDinheiro);
  });

  it('formata em reais e em dolares para mensagens ao usuario', () => {
    expect(Dinheiro.deCentavos(500n).formatar()).toBe('R$ 5,00');
    expect(Dinheiro.deCentavos(123456789n).formatar()).toBe('R$ 1.234.567,89');
    expect(Dinheiro.deCentavos(-5n).formatar()).toBe('-R$ 0,05');
    expect(Dinheiro.deCentavos(100n, 'USD').formatar()).toBe('US$ 1,00');
  });

  it('identifica o erro de invariante pelo nome', () => {
    expect(new ErroInvarianteDinheiro('x').name).toBe('ErroInvarianteDinheiro');
  });
});
