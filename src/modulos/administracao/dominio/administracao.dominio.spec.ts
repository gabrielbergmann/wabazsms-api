import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { cotacaoValidada } from './cotacao';
import { ajusteValidado, estornoValidado, precoValidado } from './dinheiro-plataforma';
import { mascararDocumento } from './documento-mascarado';
import { margemDoPedido, margemDoPeriodo, pontosBase, receitaLiquida, somar } from './indicadores';
import { motivoValidado } from './motivo';
import { periodoDoPainel, periodoDosDias } from './periodo';
import { PlataformaErros } from './plataforma.erros';

const reais = (centavos: number): Dinheiro => Dinheiro.deCentavosNumero(centavos);

function erroDe(acao: () => unknown): ErroDominio {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro;
    throw erro;
  }
  throw new Error('deveria lançar');
}

describe('motivo (RF17, RF19, RF23, RF25, RF27)', () => {
  it('aceita de 10 a 500 caracteres, sem espaços nas pontas', () => {
    expect(motivoValidado('  Fraude confirmada  ')).toBe('Fraude confirmada');
    expect(motivoValidado('x'.repeat(500))).toHaveLength(500);
  });

  it('recusa ausente, curto ou longo com PLATAFORMA_MOTIVO_OBRIGATORIO', () => {
    for (const texto of [undefined, '', '   curto   ', 'x'.repeat(501)]) {
      expect(erroDe(() => motivoValidado(texto)).codigo).toBe('PLATAFORMA_MOTIVO_OBRIGATORIO');
    }
  });
});

describe('dinheiro da plataforma', () => {
  it('preço de 100 a 100 000 centavos (RF11)', () => {
    expect(precoValidado(100).centavos).toBe(100n);
    expect(precoValidado(100_000).centavos).toBe(100_000n);
    for (const centavos of [0, 99, 100_001, 1.5, Number.NaN]) {
      const erro = erroDe(() => precoValidado(centavos));
      expect(erro.codigo).toBe('PLATAFORMA_PRECO_INVALIDO');
      expect(erro.mensagemUsuario).toContain('R$');
    }
  });

  it('ajuste com sinal, diferente de zero e até o teto (RF25, RF26)', () => {
    const teto = reais(1_000_000);
    expect(ajusteValidado(5000, teto).centavos).toBe(5000n);
    expect(ajusteValidado(-1_000_000, teto).centavos).toBe(-1_000_000n);
    expect(erroDe(() => ajusteValidado(0, teto)).codigo).toBe('PLATAFORMA_AJUSTE_INVALIDO');
    expect(erroDe(() => ajusteValidado(0.5, teto)).codigo).toBe('PLATAFORMA_AJUSTE_INVALIDO');
    const acima = erroDe(() => ajusteValidado(1_000_001, teto));
    expect(acima.codigo).toBe('PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE');
    expect(acima.extensoes).toEqual({ maximoCentavos: 1_000_000 });
    expect(erroDe(() => ajusteValidado(-1_000_001, teto)).codigo).toBe(
      'PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE',
    );
  });

  it('estorno positivo até o estornável, com o máximo no erro (RF27, RF28)', () => {
    expect(estornoValidado(800, reais(800)).centavos).toBe(800n);
    const acima = erroDe(() => estornoValidado(900, reais(800)));
    expect(acima.codigo).toBe('PLATAFORMA_ESTORNO_INVALIDO');
    expect(acima.extensoes).toEqual({ maximoEstornavelCentavos: 800 });
    expect(acima.mensagemUsuario).toContain('8,00');
    expect(erroDe(() => estornoValidado(0, reais(800))).codigo).toBe('PLATAFORMA_ESTORNO_INVALIDO');
    expect(erroDe(() => estornoValidado(1.5, reais(800))).codigo).toBe(
      'PLATAFORMA_ESTORNO_INVALIDO',
    );
    const semCaptura = erroDe(() => estornoValidado(100, Dinheiro.zero()));
    expect(semCaptura.mensagemUsuario).toBe('Este pedido não tem valor a estornar.');
  });
});

describe('indicadores (RF21, RF29)', () => {
  it('pontos-base arredondados para baixo, também negativos; 0 sem total', () => {
    expect(pontosBase(1500n, 3200n)).toBe(4687);
    expect(pontosBase(-1n, 3n)).toBe(-3334);
    expect(pontosBase(-3n, 3n)).toBe(-10_000);
    expect(pontosBase(1n, -3n)).toBe(-3334);
    expect(pontosBase(10n, 0n)).toBe(0);
  });

  it('margem do período e do pedido, receita líquida e soma', () => {
    expect(
      margemDoPeriodo({
        receitaPedidos: reais(3200),
        estornosPedidos: reais(300),
        custoProvedores: reais(1400),
      }),
    ).toEqual({ margem: reais(1500), margemBps: 4687 });
    expect(
      margemDoPedido({ capturado: reais(1300), estornado: reais(300), custo: reais(600) }),
    ).toEqual(reais(400));
    expect(
      receitaLiquida({
        receitaPedidos: reais(3200),
        receitaLandings: reais(1500),
        estornos: reais(300),
      }),
    ).toEqual(reais(4400));
    expect(somar([])).toEqual(Dinheiro.zero());
    expect(somar([reais(600), reais(800)])).toEqual(reais(1400));
  });
});

describe('períodos', () => {
  const agora = new Date('2026-12-03T12:00:00.000Z');

  it('painel: padrão de 30 dias até agora; recusa vazio, invertido ou acima de 366 dias', () => {
    expect(periodoDoPainel({ agora })).toEqual({
      inicio: new Date('2026-11-03T12:00:00.000Z'),
      fim: agora,
    });
    const de = new Date('2026-01-01T00:00:00.000Z');
    const ate = new Date('2027-01-02T00:00:00.000Z');
    expect(periodoDoPainel({ de, ate, agora })).toEqual({ inicio: de, fim: ate });
    expect(erroDe(() => periodoDoPainel({ de, ate: de, agora })).codigo).toBe(
      'PLATAFORMA_PERIODO_INVALIDO',
    );
    expect(
      erroDe(() => periodoDoPainel({ de, ate: new Date('2027-01-03T00:00:00.000Z'), agora }))
        .codigo,
    ).toBe('PLATAFORMA_PERIODO_INVALIDO');
  });

  it('listagens: dias de São Paulo inclusivos para [inicio, fim) em UTC', () => {
    expect(periodoDosDias()).toEqual({});
    expect(periodoDosDias('2026-12-01')).toEqual({
      inicio: new Date('2026-12-01T03:00:00.000Z'),
    });
    expect(periodoDosDias(undefined, '2026-12-01')).toEqual({
      fim: new Date('2026-12-02T03:00:00.000Z'),
    });
    expect(periodoDosDias('2026-12-01', '2026-12-01')).toEqual({
      inicio: new Date('2026-12-01T03:00:00.000Z'),
      fim: new Date('2026-12-02T03:00:00.000Z'),
    });
    expect(periodoDosDias('2026-01-01', '2027-01-01')).toEqual({
      inicio: new Date('2026-01-01T03:00:00.000Z'),
      fim: new Date('2027-01-02T03:00:00.000Z'),
    });
  });

  it('listagens: recusa data inválida, invertida ou acima de 366 dias', () => {
    for (const [de, ate] of [
      ['2026-02-30', undefined],
      [undefined, '2026-13-01'],
      ['2026-12-02', '2026-12-01'],
      ['2026-01-01', '2027-01-02'],
    ] as const) {
      expect(erroDe(() => periodoDosDias(de, ate)).codigo).toBe('PLATAFORMA_PERIODO_INVALIDO');
    }
  });
});

describe('documento mascarado (RNF04)', () => {
  it('mostra só o meio do CPF e do CNPJ', () => {
    expect(mascararDocumento('CPF', '52998224725')).toBe('***.982.247-**');
    expect(mascararDocumento('CPF', '529.982.247-25')).toBe('***.982.247-**');
    expect(mascararDocumento('CNPJ', '12345678000195')).toBe('**.345.678/0001-**');
  });

  it('tamanho inesperado sai todo mascarado', () => {
    expect(mascararDocumento('CPF', '123')).toBe('***.***.***-**');
    expect(mascararDocumento('CNPJ', '123')).toBe('**.***.***/****-**');
  });
});

describe('cotação informada (RF13)', () => {
  const agora = new Date('2026-12-03T12:00:00.000Z');

  it('normaliza para 4 casas entre 1 e 20, com data até hoje', () => {
    expect(cotacaoValidada('5.4321', '2026-12-03', agora)).toEqual({
      valor: '5.4321',
      referenciaEm: '2026-12-03',
    });
    expect(cotacaoValidada(' 5.4 ', '2026-11-20', agora).valor).toBe('5.4000');
    expect(cotacaoValidada('1', '2026-11-20', agora).valor).toBe('1.0000');
    expect(cotacaoValidada('20.0000', '2026-11-20', agora).valor).toBe('20.0000');
  });

  it('recusa 5 casas, fora da faixa, formato ou data inválidos e data futura', () => {
    for (const [valor, data] of [
      ['5.43215', '2026-12-03'],
      ['0.9999', '2026-12-03'],
      ['20.0001', '2026-12-03'],
      ['5,43', '2026-12-03'],
      ['5.43', '2026-12-04'],
      ['5.43', '2026-02-30'],
      ['5.43', '03/12/2026'],
    ] as const) {
      expect(erroDe(() => cotacaoValidada(valor, data, agora)).codigo).toBe(
        'PLATAFORMA_COTACAO_INVALIDA',
      );
    }
  });
});

describe('catálogo de erros', () => {
  it('códigos de "não encontrado" da plataforma', () => {
    expect(
      [
        PlataformaErros.organizacaoNaoEncontrada(),
        PlataformaErros.usuarioNaoEncontrado(),
        PlataformaErros.pedidoNaoEncontrado(),
        PlataformaErros.provedorNaoEncontrado(),
        PlataformaErros.landingNaoEncontrada(),
      ].map((erro) => [erro.codigo, erro.tipo]),
    ).toEqual([
      ['PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA', 'NAO_ENCONTRADO'],
      ['PLATAFORMA_USUARIO_NAO_ENCONTRADO', 'NAO_ENCONTRADO'],
      ['PLATAFORMA_PEDIDO_NAO_ENCONTRADO', 'NAO_ENCONTRADO'],
      ['PLATAFORMA_PROVEDOR_NAO_ENCONTRADO', 'NAO_ENCONTRADO'],
      ['PLATAFORMA_LANDING_NAO_ENCONTRADA', 'NAO_ENCONTRADO'],
    ]);
    expect(PlataformaErros.saldoInsuficiente().codigo).toBe('CARTEIRA_SALDO_INSUFICIENTE');
  });
});
