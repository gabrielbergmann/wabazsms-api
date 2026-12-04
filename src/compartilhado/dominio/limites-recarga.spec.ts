import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from './dinheiro';
import { ehValorDeRecargaPermitido, RECARGA_MAXIMA, RECARGA_MINIMA } from './limites-recarga';

describe('limites da recarga (RF-CAR-02)', () => {
  it('aceita de R$ 10,00 a R$ 2.000,00', () => {
    expect(RECARGA_MINIMA.centavos).toBe(1000n);
    expect(RECARGA_MAXIMA.centavos).toBe(200_000n);
    expect(ehValorDeRecargaPermitido(Dinheiro.deCentavos(1000n))).toBe(true);
    expect(ehValorDeRecargaPermitido(Dinheiro.deCentavos(200_000n))).toBe(true);
    expect(ehValorDeRecargaPermitido(Dinheiro.deCentavos(999n))).toBe(false);
    expect(ehValorDeRecargaPermitido(Dinheiro.deCentavos(200_001n))).toBe(false);
  });
});
