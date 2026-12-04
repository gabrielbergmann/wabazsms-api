import { describe, expect, it } from '@jest/globals';
import { duracaoIsoEmSegundos } from './duracao-iso';

describe('duracaoIsoEmSegundos', () => {
  it('converte dias, horas, minutos e segundos', () => {
    expect(duracaoIsoEmSegundos('PT30M')).toBe(1800);
    expect(duracaoIsoEmSegundos('P1DT12H')).toBe(129_600);
    expect(duracaoIsoEmSegundos('P30D')).toBe(2_592_000);
    expect(duracaoIsoEmSegundos('PT1H1M1S')).toBe(3661);
  });

  it('recusa formato fora do esperado', () => {
    for (const texto of ['', 'P', 'PT', 'P1D T1H', 'P1Y', '30M', 'PT1.5H']) {
      expect(duracaoIsoEmSegundos(texto)).toBeNull();
    }
  });
});
