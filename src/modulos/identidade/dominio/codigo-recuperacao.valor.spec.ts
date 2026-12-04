import { describe, expect, it } from '@jest/globals';
import { CodigoRecuperacao } from './codigo-recuperacao.valor';

describe('CodigoRecuperacao', () => {
  it('monta XXXXX-XXXXX em base32 a partir de 7 bytes', () => {
    const codigo = CodigoRecuperacao.deBytes(Uint8Array.from([1, 2, 3, 4, 5, 6, 7]));
    expect(codigo).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
    expect(codigo).toBe('AEBAG-BAFAY');
  });

  it('normaliza minusculas, espacos e falta de hifen', () => {
    expect(CodigoRecuperacao.normalizar('aebag bafay')).toBe('AEBAG-BAFAY');
    expect(CodigoRecuperacao.normalizar('AEBAGBAFAY')).toBe('AEBAG-BAFAY');
  });

  it('recusa formato errado', () => {
    expect(CodigoRecuperacao.normalizar('AEBAG-BAFA1')).toBeNull();
    expect(CodigoRecuperacao.normalizar('AEBAG')).toBeNull();
  });
});
