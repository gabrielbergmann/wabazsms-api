import { describe, expect, it } from '@jest/globals';
import { CATALOGO_PROVEDORES, ehCodigoProvedor } from './codigo-provedor';
import { ErroProvedor } from './erro-provedor';
import { ProvedoresErros } from './provedores.erros';
import { CodigoRecebidoEvento, TentativaEncerradaEvento } from './provedores.eventos';
import { calcularTaxaEntrega } from './taxa-entrega';
import { decimalParaCentavos, normalizarTelefoneBrasil } from './valores-fornecedor';

describe('decimalParaCentavos', () => {
  it.each([
    ['4.5', 'cima', 450n],
    [1.65, 'cima', 165n],
    ['463.02', 'baixo', 46302n],
    ['10', 'cima', 1000n],
    ['0.101', 'cima', 11n],
    ['0.101', 'baixo', 10n],
    ['0.100', 'cima', 10n],
    ['-1.005', 'baixo', -101n],
    ['-1.005', 'cima', -100n],
    [' 2.30 ', 'cima', 230n],
  ] as const)('converte %p arredondando para %s', (valor, arredondamento, esperado) => {
    expect(decimalParaCentavos(valor, arredondamento)).toBe(esperado);
  });

  it.each(['1,50', '1e3', 'abc', ''])('recusa formato estranho %p', (valor) => {
    expect(decimalParaCentavos(valor, 'cima')).toBeNull();
  });
});

describe('normalizarTelefoneBrasil', () => {
  it.each([
    ['5511999990000', '+5511999990000'],
    ['+55 (11) 99999-0000', '+5511999990000'],
    ['11999990000', '+5511999990000'],
    ['1133330000', '+551133330000'],
    ['551133330000', '+551133330000'],
  ])('normaliza %p', (valor, esperado) => {
    expect(normalizarTelefoneBrasil(valor)).toBe(esperado);
  });

  it.each(['123', '4411999990000', ''])('recusa %p', (valor) => {
    expect(normalizarTelefoneBrasil(valor)).toBeNull();
  });
});

describe('calcularTaxaEntrega', () => {
  const base = { amostraMinima: 20, taxaPadraoPercentual: 70 };

  it('usa a taxa medida com amostra suficiente, com uma casa', () => {
    expect(calcularTaxaEntrega({ ...base, sucessos: 16, falhas: 2, taxaDeclarada: 50 })).toEqual({
      percentual: 50,
      amostra: 18,
      origem: 'DECLARADA',
    });
    expect(calcularTaxaEntrega({ ...base, sucessos: 16, falhas: 5, taxaDeclarada: 50 })).toEqual({
      percentual: 76.2,
      amostra: 21,
      origem: 'MEDIDA',
    });
  });

  it('critério RF08: 24/27 = 88,9%; amostra pequena usa a declarada ou a padrão', () => {
    const regras = { amostraMinima: 20, taxaPadraoPercentual: 50 };
    expect(
      calcularTaxaEntrega({ ...regras, sucessos: 24, falhas: 3, taxaDeclarada: null }).percentual,
    ).toBe(88.9);
    expect(
      calcularTaxaEntrega({ ...regras, sucessos: 8, falhas: 2, taxaDeclarada: 70 }).percentual,
    ).toBe(70);
    expect(
      calcularTaxaEntrega({ ...regras, sucessos: 8, falhas: 2, taxaDeclarada: null }).percentual,
    ).toBe(50);
  });

  it('cai na taxa padrão sem amostra nem declarada', () => {
    expect(calcularTaxaEntrega({ ...base, sucessos: 0, falhas: 0, taxaDeclarada: null })).toEqual({
      percentual: 70,
      amostra: 0,
      origem: 'PADRAO',
    });
  });

  it('amostra mínima zero sem tentativas não divide por zero', () => {
    expect(
      calcularTaxaEntrega({
        ...base,
        amostraMinima: 0,
        sucessos: 0,
        falhas: 0,
        taxaDeclarada: null,
      }).origem,
    ).toBe('PADRAO');
  });
});

describe('catálogo, erros e eventos', () => {
  it('reconhece só códigos do catálogo', () => {
    expect(ehCodigoProvedor('SVN')).toBe(true);
    expect(ehCodigoProvedor('svn')).toBe(false);
    expect(CATALOGO_PROVEDORES.ONLINESIM.moeda).toBe('USD');
  });

  it('ErroProvedor separa falhas temporárias', () => {
    const temporario = new ErroProvedor({
      provedor: 'SVN',
      operacao: 'compra',
      categoria: 'LIMITE',
    });
    const definitivo = new ErroProvedor({
      provedor: 'SVN',
      operacao: 'compra',
      categoria: 'SEM_SALDO',
      detalhe: 'NO_BALANCE',
      tempoEsgotado: true,
    });
    expect(temporario.temporario).toBe(true);
    expect(temporario.detalhe).toBe('');
    expect(temporario.tempoEsgotado).toBe(false);
    expect(definitivo.temporario).toBe(false);
    expect(definitivo.message).toBe('SVN compra: SEM_SALDO');
    expect(definitivo.tempoEsgotado).toBe(true);
  });

  it('catálogo de erros tem códigos e tipos estáveis', () => {
    const erros = [
      [ProvedoresErros.semNumeroDisponivel(), 'PROVEDORES_SEM_NUMERO_DISPONIVEL', 'INDISPONIVEL'],
      [
        ProvedoresErros.provedorNaoEncontrado('X'),
        'PROVEDORES_PROVEDOR_NAO_ENCONTRADO',
        'NAO_ENCONTRADO',
      ],
      [ProvedoresErros.configuracaoInvalida([]), 'PROVEDORES_CONFIGURACAO_INVALIDA', 'VALIDACAO'],
      [ProvedoresErros.credencialAusente('SVN'), 'PROVEDORES_CREDENCIAL_AUSENTE', 'REGRA_NEGOCIO'],
      [ProvedoresErros.simuladoEmProducao(), 'PROVEDORES_SIMULADO_EM_PRODUCAO', 'REGRA_NEGOCIO'],
      [ProvedoresErros.cotacaoInvalida(), 'PROVEDORES_COTACAO_INVALIDA', 'VALIDACAO'],
      [
        ProvedoresErros.webhookAssinaturaInvalida('X'),
        'PROVEDORES_WEBHOOK_ASSINATURA_INVALIDA',
        'NAO_AUTENTICADO',
      ],
      [
        ProvedoresErros.webhookTokenInvalido(),
        'PROVEDORES_WEBHOOK_TOKEN_INVALIDO',
        'NAO_ENCONTRADO',
      ],
      [
        ProvedoresErros.tentativaNaoEncontrada('t'),
        'PROVEDORES_TENTATIVA_NAO_ENCONTRADA',
        'NAO_ENCONTRADO',
      ],
      [
        ProvedoresErros.novoSmsIndisponivel('X'),
        'PROVEDORES_NOVO_SMS_INDISPONIVEL',
        'REGRA_NEGOCIO',
      ],
      [
        ProvedoresErros.integracaoIndisponivel({}),
        'PROVEDORES_INTEGRACAO_INDISPONIVEL',
        'INTEGRACAO',
      ],
    ] as const;
    for (const [erro, codigo, tipo] of erros) {
      expect(erro.codigo).toBe(codigo);
      expect(erro.tipo).toBe(tipo);
    }
    expect(ProvedoresErros.configuracaoInvalida([]).mensagemUsuario).toContain('configuração.');
    expect(ProvedoresErros.configuracaoInvalida(['urlBase']).mensagemUsuario).toContain('urlBase');
  });

  it('eventos levam ids e horário, nunca o código', () => {
    const quando = new Date('2026-12-03T12:00:00.000Z');
    const recebido = new CodigoRecebidoEvento('t', 'p', 'o', true, quando);
    const encerrada = new TentativaEncerradaEvento('t', 'p', 'o', quando);
    expect(recebido.nome).toBe('provedores.codigo_recebido');
    expect(recebido.recebidoEm).toBe(quando);
    expect(encerrada.nome).toBe('provedores.tentativa_encerrada');
    expect(encerrada.motivo).toBe('PROVEDOR');
  });
});
