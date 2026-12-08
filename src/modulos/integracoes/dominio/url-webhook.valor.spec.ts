import { describe, expect, it } from '@jest/globals';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { type RegrasUrlWebhook, URL_WEBHOOK_MAXIMO, UrlWebhook } from './url-webhook.valor';

const PROIBIDOS = new Set(['127.0.0.1', '::1', '10.0.0.1', '::ffff:7f00:1']);

const producao: RegrasUrlWebhook = {
  exigirHttps: true,
  redePrivadaPermitida: false,
  enderecoProibido: (ip) => PROIBIDOS.has(ip),
};
const local: RegrasUrlWebhook = { ...producao, exigirHttps: false, redePrivadaPermitida: true };

function motivoDe(texto: string, regras: RegrasUrlWebhook): string {
  try {
    UrlWebhook.criar(texto, regras);
  } catch (erro) {
    if (erro instanceof ErroDominio && erro.codigo === 'WEBHOOK_URL_NAO_PERMITIDA') {
      return String(erro.contexto['motivo']);
    }
    throw erro;
  }
  return 'ACEITA';
}

describe('UrlWebhook', () => {
  it('aceita https pública e guarda normalizada', () => {
    expect(UrlWebhook.criar('  https://Exemplo.com.br/webhooks?x=1 ', producao).valor).toBe(
      'https://exemplo.com.br/webhooks?x=1',
    );
  });

  it.each([
    ['http://exemplo.com/', 'protocolo'],
    ['ftp://exemplo.com/', 'protocolo'],
    ['https://user:pw@x.com', 'credenciais'],
    ['https://user@x.com', 'credenciais'],
    ['https://localhost', 'localhost'],
    ['https://api.localhost./x', 'localhost'],
    ['https://LOCALHOST.', 'localhost'],
    ['https://127.0.0.1', 'endereco'],
    ['https://0x7f.1/', 'endereco'],
    ['https://[::1]', 'endereco'],
    ['https://[::ffff:127.0.0.1]/', 'endereco'],
    ['https://10.0.0.1:8443/', 'endereco'],
    ['não é url', 'formato'],
    [`https://x.com/${'a'.repeat(URL_WEBHOOK_MAXIMO)}`, 'tamanho'],
    [`https://x.com/${'é'.repeat(700)}`, 'tamanho'],
  ])('recusa %p em produção (%s)', (texto, motivo) => {
    expect(motivoDe(texto, producao)).toBe(motivo);
  });

  it('aceita IP literal público em produção', () => {
    expect(motivoDe('https://203.0.113.10/x', producao)).toBe('ACEITA');
    expect(motivoDe('https://[2001:db8::1]/x', producao)).toBe('ACEITA');
  });

  it('fora de produção aceita http e, com rede privada permitida, localhost e IP privado', () => {
    expect(motivoDe('http://localhost:3999/receber', local)).toBe('ACEITA');
    expect(motivoDe('http://127.0.0.1:3999/', local)).toBe('ACEITA');
    expect(motivoDe('http://user:pw@127.0.0.1/', local)).toBe('credenciais');
    expect(motivoDe('http://127.0.0.1/', { ...local, redePrivadaPermitida: false })).toBe(
      'endereco',
    );
  });
});
