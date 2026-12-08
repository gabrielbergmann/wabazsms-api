import { describe, expect, it } from '@jest/globals';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { CalculadoraPrazos } from './calculadora-prazos';
import { descreverEventoPedido, formatarTelefone, TIPOS_EVENTO_PEDIDO } from './evento-pedido';
import { AVISO_VENDA_CONCLUIDA, NOME_NIVEL } from './nivel';
import { Pedido } from './pedido.entidade';
import { PedidosErros } from './pedidos.erros';
import { periodoDosPedidos } from './periodo-pedidos';
import { precoValidado } from './preco-nivel';
import { textoCodigoRecebido, textoExpirado } from './textos-notificacao';

const INICIO = new Date('2026-12-03T12:00:00.000Z');
const FIM_JANELA = new Date('2026-12-03T12:20:00.000Z');

function apos(segundos: number): Date {
  return new Date(INICIO.getTime() + segundos * 1000);
}

describe('CalculadoraPrazos', () => {
  const base = {
    criadoEm: INICIO,
    janelaExpiraEm: FIM_JANELA,
    prazoMaximoProvedorEm: apos(3600),
  };

  it('divide a janela entre as tentativas (Silver: 10 min cada)', () => {
    expect(
      CalculadoraPrazos.prazoTentativa({
        ...base,
        tentativasMaximas: 2,
        ordem: 1,
        inicio: apos(1),
      }),
    ).toEqual(apos(601));
  });

  it('Gold: 400 s por tentativa, limitado pelo fornecedor', () => {
    expect(
      CalculadoraPrazos.prazoTentativa({
        ...base,
        tentativasMaximas: 3,
        ordem: 2,
        inicio: apos(400),
        prazoMaximoProvedorEm: apos(700),
      }),
    ).toEqual(apos(700));
  });

  it('a última tentativa vai até o fim da janela ou do fornecedor', () => {
    expect(
      CalculadoraPrazos.prazoTentativa({
        ...base,
        tentativasMaximas: 2,
        ordem: 2,
        inicio: apos(600),
      }),
    ).toEqual(FIM_JANELA);
    expect(
      CalculadoraPrazos.prazoTentativa({
        ...base,
        tentativasMaximas: 1,
        ordem: 1,
        inicio: apos(1),
      }),
    ).toEqual(FIM_JANELA);
    expect(CalculadoraPrazos.limiteDaTentativa(FIM_JANELA, apos(900))).toEqual(apos(900));
  });

  it('nunca passa do fim da janela', () => {
    expect(
      CalculadoraPrazos.prazoTentativa({
        ...base,
        tentativasMaximas: 2,
        ordem: 1,
        inicio: apos(1000),
      }),
    ).toEqual(FIM_JANELA);
  });
});

describe('linha do tempo', () => {
  it('formata telefone brasileiro e mantém os outros', () => {
    expect(formatarTelefone('+5511988427310')).toBe('+55 11 98842-7310');
    expect(formatarTelefone('+551133334444')).toBe('+55 11 3333-4444');
    expect(formatarTelefone('+14155550100')).toBe('+14155550100');
  });

  it('descreve cada tipo sem expor o código', () => {
    const numero = { numeroTelefone: '+5511988427310' };
    const descricoes = TIPOS_EVENTO_PEDIDO.map((tipo) =>
      descreverEventoPedido({ tipo, dados: numero }),
    );
    expect(descricoes).toEqual([
      'Pedido criado',
      'Número obtido: +55 11 98842-7310',
      'Aguardando o código',
      'Novo número: +55 11 98842-7310',
      'Código recebido',
      'Novo SMS solicitado',
      'Novo código recebido',
      'Pedido concluído',
      'Pedido cancelado',
      'Pedido expirado: o valor voltou para o saldo',
      'Estorno de R$ 0,00',
    ]);
    expect(descreverEventoPedido({ tipo: 'CANCELADO', dados: { motivo: 'CLIENTE' } })).toBe(
      'Pedido cancelado pelo cliente',
    );
    expect(
      descreverEventoPedido({ tipo: 'CANCELADO', dados: { motivo: 'SEM_NUMERO_DISPONIVEL' } }),
    ).toBe('Pedido cancelado: sem número disponível');
    expect(descreverEventoPedido({ tipo: 'ESTORNADO', dados: { valorCentavos: '1300' } })).toBe(
      'Estorno de R$ 13,00',
    );
    expect(descreverEventoPedido({ tipo: 'NUMERO_OBTIDO', dados: {} })).toBe('Número obtido: ');
  });
});

describe('preço do nível', () => {
  it('aceita de R$ 1,00 a R$ 1.000,00 e null remove', () => {
    expect(precoValidado(100)?.centavos).toBe(100n);
    expect(precoValidado(100_000)?.centavos).toBe(100_000n);
    expect(precoValidado(null)).toBeNull();
  });

  it.each([99, 100_001, 1.5, Number.MAX_SAFE_INTEGER + 1])('recusa %p', (valor) => {
    expect(() => precoValidado(valor)).toThrow('PEDIDO_PRECO_INVALIDO');
  });
});

describe('período da listagem', () => {
  it('sem datas não filtra', () => {
    expect(periodoDosPedidos()).toEqual({});
  });

  it('converte os dias de São Paulo para UTC, com fim exclusivo', () => {
    expect(periodoDosPedidos('2026-12-01', '2026-12-03')).toEqual({
      inicio: new Date('2026-12-01T03:00:00.000Z'),
      fim: new Date('2026-12-04T03:00:00.000Z'),
    });
    expect(periodoDosPedidos('2026-12-01')).toEqual({
      inicio: new Date('2026-12-01T03:00:00.000Z'),
    });
    expect(periodoDosPedidos(undefined, '2026-12-31')).toEqual({
      fim: new Date('2027-01-01T03:00:00.000Z'),
    });
  });

  it.each([
    ['2026-02-30', undefined, 'de'],
    [undefined, '2026-13-01', 'ate'],
    ['2026-12-05', '2026-12-01', 'ate'],
    ['2025-01-01', '2026-12-31', 'ate'],
  ])('recusa de=%p ate=%p', (de, ate, campo) => {
    let recusa: unknown;
    try {
      periodoDosPedidos(de, ate);
    } catch (erro) {
      recusa = erro;
    }
    expect(recusa).toBeInstanceOf(ErroValidacao);
    expect((recusa as ErroValidacao).erros[0]?.campo).toBe(campo);
  });
});

describe('textos e catálogo', () => {
  const pedido = Pedido.reconstituir({
    id: 'p',
    organizacaoId: 'o',
    usuarioId: 'u',
    chaveApiId: null,
    nivel: 'SILVER',
    status: 'EXPIRADO',
    motivoCancelamento: null,
    preco: Dinheiro.deCentavos(1300n),
    numeroTelefone: '+5511988427310',
    tentativaAtualId: 't',
    tentativaAtualOrdem: 1,
    tentativasMaximas: 2,
    janelaExpiraEm: FIM_JANELA,
    tentativaPrazoEm: null,
    cancelavelApos: null,
    suportaNovoSms: false,
    codigoRecebido: null,
    codigoRecebidoEm: null,
    codigoApagadoEm: null,
    novoSmsSolicitadoEm: null,
    ativacaoWaba: null,
    aceiteVendaConcluidaEm: INICIO,
    finalizadoEm: FIM_JANELA,
    estorno: null,
    estornadoEm: null,
    criadoEm: INICIO,
    atualizadoEm: FIM_JANELA,
  });

  it('notificações com os textos da spec, sem o código', () => {
    expect(textoCodigoRecebido(pedido)).toEqual({
      titulo: 'Código recebido',
      mensagem: 'O código do número +55 11 98842-7310 chegou.',
    });
    expect(textoExpirado(pedido)).toEqual({
      titulo: 'Pedido expirado',
      mensagem:
        'O pedido Silver do número +55 11 98842-7310 terminou sem código. R$ 13,00 voltaram para o seu saldo.',
    });
    const semNumero = Pedido.reconstituir({ ...pedido.paraProps(), numeroTelefone: null });
    expect(textoCodigoRecebido(semNumero).mensagem).toBe('O código do número  chegou.');
    expect(textoExpirado(semNumero).mensagem).toContain('do número  terminou');
  });

  it('nomes dos níveis e aviso de venda concluída', () => {
    expect(NOME_NIVEL).toEqual({ BRONZE: 'Bronze', SILVER: 'Silver', GOLD: 'Gold' });
    expect(AVISO_VENDA_CONCLUIDA).toContain('a compra está concluída');
  });

  it.each([
    [PedidosErros.nivelIndisponivel('GOLD'), 'PEDIDO_NIVEL_INDISPONIVEL', 'REGRA_NEGOCIO'],
    [PedidosErros.semNumeroDisponivel('GOLD'), 'PEDIDO_SEM_NUMERO_DISPONIVEL', 'INDISPONIVEL'],
    [PedidosErros.limiteEmAndamento(30), 'PEDIDO_LIMITE_EM_ANDAMENTO', 'REGRA_NEGOCIO'],
    [PedidosErros.naoEncontrado('p'), 'PEDIDO_NAO_ENCONTRADO', 'NAO_ENCONTRADO'],
    [PedidosErros.cancelamentoNaoPermitido('X'), 'PEDIDO_CANCELAMENTO_NAO_PERMITIDO', 'CONFLITO'],
    [PedidosErros.codigoJaRecebido(), 'PEDIDO_CODIGO_JA_RECEBIDO', 'CONFLITO'],
    [PedidosErros.estornoNaoPermitido('X'), 'PEDIDO_ESTORNO_NAO_PERMITIDO', 'CONFLITO'],
    [PedidosErros.precoInvalido(), 'PEDIDO_PRECO_INVALIDO', 'VALIDACAO'],
    [PedidosErros.semOrganizacaoAtiva(), 'PEDIDO_SEM_ORGANIZACAO_ATIVA', 'PROIBIDO'],
  ])('erro %#', (erro, codigo, tipo) => {
    expect(erro).toMatchObject({ codigo, tipo });
    expect(erro.mensagemUsuario.length).toBeGreaterThan(10);
  });
});
