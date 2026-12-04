import { describe, expect, it } from '@jest/globals';
import {
  chavePadrao,
  ErroNotificacaoInvalida,
  MENSAGEM_MAXIMA,
  Notificacao,
  type NovaNotificacao,
  TITULO_MAXIMO,
} from './notificacao.entidade';

const AGORA = new Date('2026-12-03T12:00:00.000Z');

const nova = (mudancas: Partial<NovaNotificacao> = {}): NovaNotificacao => ({
  id: 'n1',
  usuarioId: 'u1',
  organizacaoId: 'org-1',
  tipo: 'pedido.codigo_recebido',
  titulo: '  Código recebido  ',
  mensagem: ' O pedido recebeu um código. ',
  referencia: { tipo: 'pedido', id: 'p1' },
  agora: AGORA,
  ...mudancas,
});

describe('Notificacao', () => {
  it('cria com texto aparado, sem link, não lida e com a chave padrão (RF24)', () => {
    const props = Notificacao.criar(nova()).paraProps();
    expect(props).toEqual({
      id: 'n1',
      usuarioId: 'u1',
      organizacaoId: 'org-1',
      tipo: 'pedido.codigo_recebido',
      titulo: 'Código recebido',
      mensagem: 'O pedido recebeu um código.',
      link: null,
      referenciaTipo: 'pedido',
      referenciaId: 'p1',
      chaveDeduplicacao: 'pedido.codigo_recebido:pedido:p1',
      lidaEm: null,
      criadoEm: AGORA,
    });
    expect(chavePadrao('a.b', { tipo: 'x', id: '1' })).toBe('a.b:x:1');
  });

  it('aceita link relativo, chave própria e organização nula (plataforma)', () => {
    const notificacao = Notificacao.criar(
      nova({ link: '/pedidos/p1?aba=sms', chaveDeduplicacao: 'minha-chave', organizacaoId: null }),
    );
    expect(notificacao.organizacaoId).toBeNull();
    expect(notificacao.usuarioId).toBe('u1');
    expect(notificacao.id).toBe('n1');
    expect(notificacao.paraProps().link).toBe('/pedidos/p1?aba=sms');
    expect(notificacao.paraProps().chaveDeduplicacao).toBe('minha-chave');
    expect(Notificacao.reconstituir(notificacao.paraProps()).paraProps()).toEqual(
      notificacao.paraProps(),
    );
  });

  it.each([
    ['tipo sem módulo', { tipo: 'codigo' }],
    ['tipo com maiúscula', { tipo: 'Pedido.codigo' }],
    ['título vazio', { titulo: '   ' }],
    ['título longo', { titulo: 'a'.repeat(TITULO_MAXIMO + 1) }],
    ['mensagem vazia', { mensagem: '' }],
    ['mensagem longa', { mensagem: 'a'.repeat(MENSAGEM_MAXIMA + 1) }],
    ['link absoluto', { link: 'https://malicioso.com' }],
    ['link de protocolo relativo', { link: '//malicioso.com' }],
    ['link com barra invertida', { link: '/\\malicioso.com' }],
    ['link com espaço', { link: '/a b' }],
    ['referência sem id', { referencia: { tipo: 'pedido', id: '' } }],
    ['referência sem tipo', { referencia: { tipo: '', id: 'p1' } }],
  ] as const)('recusa %s como erro de programação', (_caso, mudancas) => {
    expect(() => Notificacao.criar(nova(mudancas))).toThrow(ErroNotificacaoInvalida);
  });
});
