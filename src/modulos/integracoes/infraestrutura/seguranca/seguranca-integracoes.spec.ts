import { describe, expect, it } from '@jest/globals';
import { createHmac } from 'node:crypto';
import { lerChaveApi, montarChaveApi } from '../../dominio/chave-api.entidade';
import { AssinadorWebhookHmac, VERSAO_ASSINATURA } from './assinador-webhook.hmac';
import { SegredosIntegracoesNode } from './segredos-integracoes.node';
import {
  FAIXAS_IPV4_RECUSADAS,
  FAIXAS_IPV6_RECUSADAS,
  ValidadorDestinoBlockList,
} from './validador-destino.blocklist';

describe('SegredosIntegracoesNode (ADR-002)', () => {
  const segredos = new SegredosIntegracoesNode();

  it('gera prefixo de 12 hex e segredo de 43 base64url que montam uma chave válida', () => {
    const prefixo = segredos.gerarPrefixoChave();
    const segredo = segredos.gerarSegredoChave();
    expect(prefixo).toMatch(/^[0-9a-f]{12}$/);
    expect(segredo).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(lerChaveApi(montarChaveApi(prefixo, segredo))).toEqual({ prefixo, segredo });
    expect(segredos.gerarPrefixoChave()).not.toBe(prefixo);
    expect(segredos.gerarSegredoChave()).not.toBe(segredo);
  });

  it('guarda o SHA-256 hex e confere o segredo em tempo constante', () => {
    const segredo = segredos.gerarSegredoChave();
    const hash = segredos.hashSegredoChave(segredo);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(segredo);
    expect(segredos.segredoConfere(segredo, hash)).toBe(true);
    const trocado = `${segredo.slice(0, -1)}${segredo.endsWith('A') ? 'B' : 'A'}`;
    expect(segredos.segredoConfere(trocado, hash)).toBe(false);
  });

  it('hash guardado fora do formato nunca confere (nem o de zeros)', () => {
    const segredo = segredos.gerarSegredoChave();
    expect(segredos.segredoConfere(segredo, 'nao-e-hash')).toBe(false);
    expect(segredos.segredoConfere(segredo, '0'.repeat(64))).toBe(false);
    expect(segredos.segredoConfere(segredo, segredos.hashSegredoChave(segredo).toUpperCase())).toBe(
      false,
    );
  });

  it('gera segredo de webhook whsec_ com 43 caracteres base64url', () => {
    const segredo = segredos.gerarSegredoWebhook();
    expect(segredo).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(segredos.gerarSegredoWebhook()).not.toBe(segredo);
  });
});

describe('AssinadorWebhookHmac (RF21, ADR-004)', () => {
  const assinador = new AssinadorWebhookHmac();
  const segredo = 'whsec_segredo-de-teste';
  const corpo = '{"id":"e1","tipo":"webhook.teste","dados":{"mensagem":"olá"}}';

  it('assina v1=HMAC-SHA256(segredo, "<timestamp>.<corpo>") em hex', () => {
    const esperado = createHmac('sha256', segredo).update(`1764763200.${corpo}`).digest('hex');
    expect(assinador.assinar(segredo, 1_764_763_200, corpo)).toBe(
      `${VERSAO_ASSINATURA}=${esperado}`,
    );
    expect(assinador.assinar(segredo, 1_764_763_200, corpo)).toMatch(/^v1=[0-9a-f]{64}$/);
  });

  it('muda com o segredo, o carimbo ou um byte do corpo', () => {
    const base = assinador.assinar(segredo, 100, corpo);
    expect(assinador.assinar(`${segredo}x`, 100, corpo)).not.toBe(base);
    expect(assinador.assinar(segredo, 101, corpo)).not.toBe(base);
    expect(assinador.assinar(segredo, 100, `${corpo} `)).not.toBe(base);
  });
});

describe('ValidadorDestinoBlockList (RF18, RF27, ADR-006)', () => {
  const validador = new ValidadorDestinoBlockList();

  it('recusa o primeiro e o último endereço de cada faixa IPv4 da spec', () => {
    expect(FAIXAS_IPV4_RECUSADAS).toHaveLength(11);
    const recusados = [
      '0.0.0.0',
      '0.255.255.255',
      '10.0.0.1',
      '10.255.255.255',
      '100.64.0.1',
      '100.127.255.255',
      '127.0.0.1',
      '127.255.255.254',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.255',
      '192.0.0.1',
      '192.168.1.10',
      '198.18.0.1',
      '198.19.255.255',
      '224.0.0.1',
      '239.255.255.255',
      '240.0.0.1',
      '255.255.255.255',
    ];
    for (const ip of recusados) expect([ip, validador.enderecoProibido(ip)]).toEqual([ip, true]);
  });

  it('aceita IPv4 público, inclusive vizinho das faixas', () => {
    const aceitos = [
      '1.1.1.1',
      '8.8.8.8',
      '100.63.255.255',
      '100.128.0.0',
      '172.15.255.255',
      '172.32.0.0',
      '192.0.1.1',
      '198.17.255.255',
      '198.20.0.0',
      '203.0.113.10',
      '223.255.255.255',
    ];
    for (const ip of aceitos) expect([ip, validador.enderecoProibido(ip)]).toEqual([ip, false]);
  });

  it('recusa IPv6 não especificado, loopback, ULA, link-local e multicast', () => {
    expect(FAIXAS_IPV6_RECUSADAS).toHaveLength(5);
    for (const ip of ['::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'febf::1', 'ff02::1']) {
      expect([ip, validador.enderecoProibido(ip)]).toEqual([ip, true]);
    }
    for (const ip of ['2001:4860:4860::8888', '2606:4700:4700::1111', 'fec0::1']) {
      expect([ip, validador.enderecoProibido(ip)]).toEqual([ip, false]);
    }
  });

  it('confere IPv4 mapeado em IPv6 contra as faixas IPv4', () => {
    for (const ip of ['::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.1.2.3', '::ffff:a9fe:a9fe']) {
      expect([ip, validador.enderecoProibido(ip)]).toEqual([ip, true]);
    }
    for (const ip of ['::ffff:8.8.8.8', '::ffff:808:808']) {
      expect([ip, validador.enderecoProibido(ip)]).toEqual([ip, false]);
    }
  });

  it('recusa texto que não é IP (falha fechada)', () => {
    for (const texto of ['', 'localhost', 'exemplo.com', '999.1.1.1', 'fe80::1%eth0', '[::1]']) {
      expect([texto, validador.enderecoProibido(texto)]).toEqual([texto, true]);
    }
  });
});
