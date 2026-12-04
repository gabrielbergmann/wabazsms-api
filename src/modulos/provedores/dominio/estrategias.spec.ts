import { describe, expect, it } from '@jest/globals';
import {
  type CandidatoRoteamento,
  ESTRATEGIAS_POR_NIVEL,
  EstrategiaMaiorTaxa,
  EstrategiaMenorCusto,
} from './estrategias';

const candidato = (mudancas: Partial<CandidatoRoteamento>): CandidatoRoteamento => ({
  codigo: 'SMS24H',
  prioridade: 10,
  disponivel: true,
  custoBrlCentavos: 300n,
  custoPremiumBrlCentavos: null,
  taxaEntregaPercentual: 70,
  ...mudancas,
});

describe('EstrategiaMenorCusto (Bronze e Silver)', () => {
  const estrategia = new EstrategiaMenorCusto();

  it('ordena pelo menor custo, desempata pela prioridade e pelo código', () => {
    const escolhas = estrategia.ordenar(
      [
        candidato({ codigo: 'SVN', custoBrlCentavos: 400n, prioridade: 1 }),
        candidato({ codigo: 'CHIPSMS', custoBrlCentavos: 300n, prioridade: 30 }),
        candidato({ codigo: 'SMS24H', custoBrlCentavos: 300n, prioridade: 10 }),
        candidato({ codigo: 'ONLINESIM', custoBrlCentavos: 300n, prioridade: 10 }),
      ],
      1000n,
    );
    expect(escolhas.map((escolha) => escolha.codigo)).toEqual([
      'ONLINESIM',
      'SMS24H',
      'CHIPSMS',
      'SVN',
    ]);
    expect(escolhas.every((escolha) => !escolha.premium)).toBe(true);
  });

  it('descarta indisponível e custo acima do preço de venda', () => {
    const escolhas = estrategia.ordenar(
      [
        candidato({ codigo: 'SVN', disponivel: false }),
        candidato({ codigo: 'CHIPSMS', custoBrlCentavos: 501n }),
        candidato({ codigo: 'SMS24H', custoBrlCentavos: 500n }),
      ],
      500n,
    );
    expect(escolhas).toEqual([{ codigo: 'SMS24H', premium: false, custoBrlCentavos: 500n }]);
  });
});

describe('EstrategiaMaiorTaxa (Gold)', () => {
  const estrategia = new EstrategiaMaiorTaxa();

  it('ordena pela maior taxa e depois pelo custo, prioridade e código', () => {
    const escolhas = estrategia.ordenar(
      [
        candidato({ codigo: 'SMS24H', taxaEntregaPercentual: 80, custoBrlCentavos: 300n }),
        candidato({ codigo: 'SVN', taxaEntregaPercentual: 90, custoBrlCentavos: 700n }),
        candidato({ codigo: 'CHIPSMS', taxaEntregaPercentual: 80, custoBrlCentavos: 200n }),
        candidato({
          codigo: 'ONLINESIM',
          taxaEntregaPercentual: 80,
          custoBrlCentavos: 200n,
          prioridade: 5,
        }),
        candidato({
          codigo: 'SIMULADO',
          taxaEntregaPercentual: 80,
          custoBrlCentavos: 200n,
          prioridade: 5,
        }),
      ],
      1000n,
    );
    expect(escolhas.map((escolha) => escolha.codigo)).toEqual([
      'SVN',
      'ONLINESIM',
      'SIMULADO',
      'CHIPSMS',
      'SMS24H',
    ]);
  });

  it('usa premium quando cabe no preço, senão a opção comum, e descarta o que não cabe', () => {
    const escolhas = estrategia.ordenar(
      [
        candidato({ codigo: 'CHIPSMS', custoPremiumBrlCentavos: 500n, taxaEntregaPercentual: 95 }),
        candidato({ codigo: 'SIMULADO', custoPremiumBrlCentavos: 900n, taxaEntregaPercentual: 90 }),
        candidato({ codigo: 'SVN', custoBrlCentavos: 700n }),
        candidato({ codigo: 'ONLINESIM', disponivel: false }),
      ],
      600n,
    );
    expect(escolhas).toEqual([
      { codigo: 'CHIPSMS', premium: true, custoBrlCentavos: 500n },
      { codigo: 'SIMULADO', premium: false, custoBrlCentavos: 300n },
    ]);
  });

  it('critérios da spec: RF09 (Silver), RF10 (Gold premium) e RF11 (teto de preço)', () => {
    // RF09: B já usado no pedido sai antes (LeitorCandidatos); entre A 500 e C 480, C.
    const silver = ESTRATEGIAS_POR_NIVEL.SILVER.ordenar(
      [
        candidato({ codigo: 'SMS24H', custoBrlCentavos: 500n }),
        candidato({ codigo: 'CHIPSMS', custoBrlCentavos: 480n }),
      ],
      1000n,
    );
    expect(silver[0]?.codigo).toBe('CHIPSMS');
    // RF10: A 90%, B 95% com premium: compra em B premium.
    const gold = ESTRATEGIAS_POR_NIVEL.GOLD.ordenar(
      [
        candidato({ codigo: 'SMS24H', taxaEntregaPercentual: 90 }),
        candidato({ codigo: 'CHIPSMS', taxaEntregaPercentual: 95, custoPremiumBrlCentavos: 600n }),
      ],
      1000n,
    );
    expect(gold[0]).toEqual({ codigo: 'CHIPSMS', premium: true, custoBrlCentavos: 600n });
    // RF11: preço 900, custos 950 e 880: só o de 880.
    for (const nivel of ['BRONZE', 'GOLD'] as const) {
      expect(
        ESTRATEGIAS_POR_NIVEL[nivel]
          .ordenar(
            [
              candidato({ codigo: 'SVN', custoBrlCentavos: 950n }),
              candidato({ codigo: 'SMS24H', custoBrlCentavos: 880n }),
            ],
            900n,
          )
          .map((escolha) => escolha.codigo),
      ).toEqual(['SMS24H']);
    }
  });

  it('ordena entrada em qualquer ordem pelo custo', () => {
    const entrada = [900n, 100n, 500n, 300n, 700n].map((custo, i) =>
      candidato({
        codigo: (['SMS24H', 'SVN', 'CHIPSMS', 'ONLINESIM', 'SIMULADO'] as const)[i] ?? 'SVN',
        custoBrlCentavos: custo,
      }),
    );
    const custos = (nivel: 'BRONZE' | 'GOLD'): bigint[] =>
      ESTRATEGIAS_POR_NIVEL[nivel].ordenar(entrada, 1000n).map((e) => e.custoBrlCentavos);
    expect(custos('BRONZE')).toEqual([100n, 300n, 500n, 700n, 900n]);
    expect(custos('GOLD')).toEqual([100n, 300n, 500n, 700n, 900n]);
  });

  it('cada nível tem sua estratégia', () => {
    expect(ESTRATEGIAS_POR_NIVEL.BRONZE).toBe(ESTRATEGIAS_POR_NIVEL.SILVER);
    expect(ESTRATEGIAS_POR_NIVEL.GOLD).toBeInstanceOf(EstrategiaMaiorTaxa);
  });
});
