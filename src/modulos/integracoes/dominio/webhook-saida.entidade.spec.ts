import { describe, expect, it } from '@jest/globals';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { ehEventoDePedido, ehTipoEventoWebhook } from './tipo-evento-webhook';
import { UrlWebhook } from './url-webhook.valor';
import {
  type NovoWebhookSaida,
  WebhookSaida,
  motivoDesativacaoPorFalhas,
} from './webhook-saida.entidade';

const T0 = new Date('2026-12-07T12:00:00Z');
const T1 = new Date('2026-12-07T13:00:00Z');
const regras = { exigirHttps: true, redePrivadaPermitida: false, enderecoProibido: () => false };
const url = (texto: string): UrlWebhook => UrlWebhook.criar(texto, regras);

function codigoDe(acao: () => unknown): string {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

function novo(mudanca: Partial<NovoWebhookSaida> = {}): WebhookSaida {
  return WebhookSaida.criar({
    id: 'w1',
    organizacaoId: 'o1',
    url: url('https://exemplo.com/w'),
    descricao: '  Produção ',
    eventos: ['carteira.recarga_confirmada', 'pedido.numero_obtido'],
    segredoCifrado: 'cifrado',
    criadoPorUsuarioId: 'u1',
    agora: T0,
    ...mudanca,
  });
}

describe('WebhookSaida', () => {
  it('cria ativo, com eventos na ordem do catálogo', () => {
    const webhook = novo();
    expect(webhook.paraProps()).toMatchObject({
      descricao: 'Produção',
      eventos: ['pedido.numero_obtido', 'carteira.recarga_confirmada'],
      ativo: true,
      falhasSeguidas: 0,
    });
    expect(webhook.id).toBe('w1');
    expect(webhook.organizacaoId).toBe('o1');
    expect(webhook.url).toBe('https://exemplo.com/w');
    expect(webhook.segredoCifrado).toBe('cifrado');
    expect(webhook.inscritoEm('pedido.numero_obtido')).toBe(true);
    expect(webhook.inscritoEm('pedido.cancelado')).toBe(false);
    expect(novo({ descricao: '   ' }).paraProps().descricao).toBeNull();
    expect(novo({ descricao: null }).paraProps().descricao).toBeNull();
  });

  it('valida descrição e eventos', () => {
    expect(codigoDe(() => novo({ descricao: 'x'.repeat(121) }))).toBe('VALIDACAO_ENTRADA_INVALIDA');
    expect(codigoDe(() => novo({ eventos: [] }))).toBe('VALIDACAO_ENTRADA_INVALIDA');
    expect(codigoDe(() => novo({ eventos: ['pedido.expirado', 'pedido.expirado'] }))).toBe(
      'VALIDACAO_ENTRADA_INVALIDA',
    );
  });

  it('altera URL, descrição e eventos; desativar e reativar zera falhas e motivo', () => {
    const webhook = novo();
    webhook.alterar(
      { url: url('https://outro.com/'), descricao: null, eventos: ['pedido.expirado'] },
      T1,
    );
    expect(webhook.paraProps()).toMatchObject({
      url: 'https://outro.com/',
      descricao: null,
      eventos: ['pedido.expirado'],
      atualizadoEm: T1,
    });
    webhook.alterar({ ativo: false }, T1);
    expect(webhook.paraProps()).toMatchObject({ ativo: false, desativadoEm: T1 });
    expect(webhook.inscritoEm('pedido.expirado')).toBe(false);
    webhook.alterar({ ativo: false }, T0);
    expect(webhook.paraProps().desativadoEm).toBe(T1);
    webhook.registrarEntregaFalha(10, T1);
    webhook.alterar({ ativo: true }, T1);
    expect(webhook.paraProps()).toMatchObject({
      ativo: true,
      falhasSeguidas: 0,
      desativadoMotivo: null,
      desativadoEm: null,
    });
    webhook.alterar({ ativo: true }, T1);
    expect(webhook.ativo).toBe(true);
  });

  it('troca o segredo', () => {
    const webhook = novo();
    webhook.trocarSegredo('novo', T1);
    expect(webhook.segredoCifrado).toBe('novo');
    expect(webhook.paraProps().atualizadoEm).toBe(T1);
  });

  it('desativa ao chegar no limite de falhas seguidas e sucesso zera a contagem (RF24)', () => {
    const webhook = novo();
    expect(webhook.registrarEntregaComSucesso(T1)).toBe(false);
    expect(webhook.registrarEntregaFalha(3, T1)).toBe(false);
    expect(webhook.registrarEntregaComSucesso(T1)).toBe(true);
    expect(webhook.falhasSeguidas).toBe(0);
    expect(webhook.registrarEntregaFalha(2, T1)).toBe(false);
    expect(webhook.registrarEntregaFalha(2, T1)).toBe(true);
    expect(webhook.paraProps()).toMatchObject({
      ativo: false,
      desativadoMotivo: motivoDesativacaoPorFalhas(2),
      desativadoEm: T1,
    });
    expect(webhook.registrarEntregaFalha(2, T1)).toBe(false);
    expect(webhook.falhasSeguidas).toBe(3);
  });

  it('restaura sem compartilhar a lista de eventos', () => {
    const props = novo().paraProps();
    const restaurado = WebhookSaida.restaurar(props);
    expect(restaurado.paraProps()).toEqual(props);
    expect(restaurado.paraProps().eventos).not.toBe(props.eventos);
  });
});

describe('tipos de evento', () => {
  it('reconhece os eventos assináveis e os de pedido', () => {
    expect(ehTipoEventoWebhook('pedido.codigo_recebido')).toBe(true);
    expect(ehTipoEventoWebhook('webhook.teste')).toBe(false);
    expect(ehEventoDePedido('pedido.cancelado')).toBe(true);
    expect(ehEventoDePedido('webhook.teste')).toBe(false);
  });
});
