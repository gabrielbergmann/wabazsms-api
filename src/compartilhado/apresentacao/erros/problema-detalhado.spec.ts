import { describe, expect, it } from '@jest/globals';
import { BadRequestException, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { ErroDominio, ErroValidacao, type TipoErro } from '../../dominio/erro-dominio';
import { converterParaProblema } from './problema-detalhado';

const converter = (erro: unknown) => converterParaProblema(erro, '/v1/pedidos', 'rastreio-1');

describe('converterParaProblema', () => {
  it.each<[TipoErro, number]>([
    ['VALIDACAO', 400],
    ['NAO_AUTENTICADO', 401],
    ['PROIBIDO', 403],
    ['NAO_ENCONTRADO', 404],
    ['CONFLITO', 409],
    ['REGRA_NEGOCIO', 422],
    ['LIMITE_EXCEDIDO', 429],
    ['INTEGRACAO', 502],
    ['INDISPONIVEL', 503],
  ])('mapeia o tipo %s para HTTP %i', (tipo, status) => {
    const { problema } = converter(
      new ErroDominio({ codigo: 'PEDIDO_X', tipo, mensagemUsuario: 'Mensagem amigável.' }),
    );
    expect(problema).toEqual({
      type: 'about:blank',
      title: expect.any(String),
      status,
      detail: 'Mensagem amigável.',
      instance: '/v1/pedidos',
      codigo: 'PEDIDO_X',
      rastreio: 'rastreio-1',
    });
  });

  it('loga como erro so os tipos de status 5xx, com codigoErro e contexto redigido', () => {
    const integracao = converter(
      new ErroDominio({
        codigo: 'PROVEDOR_FALHA',
        tipo: 'INTEGRACAO',
        mensagemUsuario: 'Falhou.',
        contexto: { token: 'segredo', tentativa: 2 },
      }),
    );
    expect(integracao.gravidade).toBe('erro');
    expect(integracao.contextoLog).toEqual({
      codigoErro: 'PROVEDOR_FALHA',
      detalhes: { token: '[REDIGIDO]', tentativa: 2 },
    });
    expect(
      converter(new ErroDominio({ codigo: 'X', tipo: 'CONFLITO', mensagemUsuario: 'x' })).gravidade,
    ).toBe('nenhuma');
  });

  it('copia as extensoes para a raiz sem sobrescrever os membros do contrato (ADR-011 da 004)', () => {
    const { problema } = converter(
      new ErroDominio({
        codigo: 'CARTEIRA_SALDO_INSUFICIENTE',
        tipo: 'REGRA_NEGOCIO',
        mensagemUsuario: 'Saldo insuficiente. Recarregue pelo menos R$ 3,50 para continuar.',
        extensoes: { faltaCentavos: 350, status: 'falso' },
      }),
    );
    expect(problema).toMatchObject({ status: 422, faltaCentavos: 350 });
    expect(problema.detail).toContain('R$ 3,50');
  });

  it('inclui a lista de campos no erro de validacao', () => {
    const { problema } = converter(new ErroValidacao([{ campo: 'nivel', mensagem: 'Inválido' }]));
    expect(problema).toMatchObject({
      status: 400,
      title: 'Requisição inválida',
      codigo: 'VALIDACAO_ENTRADA_INVALIDA',
      erros: [{ campo: 'nivel', mensagem: 'Inválido' }],
    });
  });

  it('inclui a lista de campos em erro de negocio que a traz (LANDING_INCOMPLETA, spec 008)', () => {
    const { problema } = converter(
      new ErroDominio({
        codigo: 'LANDING_INCOMPLETA',
        tipo: 'REGRA_NEGOCIO',
        mensagemUsuario: 'Faltam campos.',
        erros: [{ campo: 'institucional.servicos', mensagem: 'Inclua um serviço.' }],
      }),
    );
    expect(problema).toMatchObject({
      status: 422,
      codigo: 'LANDING_INCOMPLETA',
      erros: [{ campo: 'institucional.servicos', mensagem: 'Inclua um serviço.' }],
    });
    expect(
      converter(new ErroDominio({ codigo: 'X', tipo: 'CONFLITO', mensagemUsuario: 'x' })).problema,
    ).not.toHaveProperty('erros');
  });

  it('converte excecoes HTTP do framework em codigos estaveis', () => {
    expect(converter(new NotFoundException()).problema.codigo).toBe('RECURSO_NAO_ENCONTRADO');
    expect(converter(new PayloadTooLargeException()).problema.codigo).toBe(
      'REQUISICAO_MUITO_GRANDE',
    );
    expect(converter(new BadRequestException()).problema.codigo).toBe('REQUISICAO_MALFORMADA');
    const recusada = converter(new ErroHttpTeste(405));
    expect(recusada.problema).toMatchObject({ status: 405, codigo: 'REQUISICAO_RECUSADA' });
  });

  it('trata excecao HTTP 5xx como erro interno', () => {
    const { problema, gravidade } = converter(new ErroHttpTeste(500));
    expect(problema.codigo).toBe('ERRO_INTERNO');
    expect(gravidade).toBe('erro');
  });

  it('converte erros do body-parser (JSON invalido e corpo grande)', () => {
    const jsonInvalido = Object.assign(new SyntaxError('Unexpected token'), {
      type: 'entity.parse.failed',
      status: 400,
    });
    expect(converter(jsonInvalido).problema).toMatchObject({
      status: 400,
      codigo: 'REQUISICAO_MALFORMADA',
    });
    const grande = Object.assign(new Error('request entity too large'), {
      type: 'entity.too.large',
      status: 413,
    });
    expect(converter(grande).problema).toMatchObject({
      status: 413,
      title: 'Conteúdo muito grande',
      codigo: 'REQUISICAO_MUITO_GRANDE',
    });
  });

  it('esconde o detalhe de erro desconhecido', () => {
    const { problema, gravidade } = converter(new Error('falha no driver: senha=123'));
    expect(problema).toMatchObject({ status: 500, title: 'Erro interno', codigo: 'ERRO_INTERNO' });
    expect(problema.detail).not.toContain('senha');
    expect(gravidade).toBe('erro');
  });
});

class ErroHttpTeste extends BadRequestException {
  constructor(private readonly codigoStatus: number) {
    super();
  }

  override getStatus(): number {
    return this.codigoStatus;
  }
}
