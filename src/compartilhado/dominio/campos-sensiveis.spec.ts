import { describe, expect, it } from '@jest/globals';
import { redigirCamposSensiveis, TEXTO_REDIGIDO } from './campos-sensiveis';

describe('redigirCamposSensiveis', () => {
  it('redige campos sensiveis em qualquer profundidade, sem diferenciar maiusculas', () => {
    const data = new Date('2026-12-03T00:00:00Z');
    const resultado = redigirCamposSensiveis({
      motivo: 'ajuste',
      CPF: '12345678909',
      quando: data,
      itens: [{ token: 'abc', valor: 1 }],
      aninhado: { segredo: 's', nome: 'x' },
    });
    expect(resultado).toEqual({
      motivo: 'ajuste',
      CPF: TEXTO_REDIGIDO,
      quando: data,
      itens: [{ token: TEXTO_REDIGIDO, valor: 1 }],
      aninhado: { segredo: TEXTO_REDIGIDO, nome: 'x' },
    });
  });

  it('devolve primitivos e nulo sem alteracao', () => {
    expect(redigirCamposSensiveis('texto')).toBe('texto');
    expect(redigirCamposSensiveis(null)).toBeNull();
  });
});
