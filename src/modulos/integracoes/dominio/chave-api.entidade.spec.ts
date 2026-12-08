import { describe, expect, it } from '@jest/globals';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import {
  ChaveApi,
  type NovaChaveApi,
  lerChaveApi,
  montarChaveApi,
  prefixoExibido,
} from './chave-api.entidade';
import { ehEscopoChaveApi } from './escopo-chave-api';

const T0 = new Date('2026-12-07T12:00:00Z');
const PREFIXO = '3f9a1c2b7d40';
const SEGREDO = 'Jq3abcdefghijklmnopqrstuvwxyzABCDEFGHIJ_-12';
const HASH = 'a'.repeat(64);

function codigoDe(acao: () => unknown): string {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

function nova(mudanca: Partial<NovaChaveApi> = {}): ChaveApi {
  return ChaveApi.criar({
    id: 'c1',
    organizacaoId: 'o1',
    nome: '  Integração WABAZ ',
    prefixo: PREFIXO,
    hashSegredo: HASH,
    escopos: ['PEDIDOS_LER', 'NUMEROS_COMPRAR'],
    ipsPermitidos: [],
    criadaPorUsuarioId: 'u1',
    agora: T0,
    ...mudanca,
  });
}

describe('formato da chave', () => {
  it('monta e lê a chave wsms_<prefixo>_<segredo>', () => {
    const chave = montarChaveApi(PREFIXO, SEGREDO);
    expect(chave).toBe(`wsms_${PREFIXO}_${SEGREDO}`);
    expect(chave).toMatch(/^wsms_[0-9a-f]{12}_[A-Za-z0-9_-]{43}$/);
    expect(lerChaveApi(chave)).toEqual({ prefixo: PREFIXO, segredo: SEGREDO });
    expect(prefixoExibido(PREFIXO)).toBe(`wsms_${PREFIXO}`);
  });

  it.each([
    '',
    `wsms_${PREFIXO}_${SEGREDO}x`,
    `wsms_${PREFIXO.toUpperCase()}_${SEGREDO}`,
    `wsmx_${PREFIXO}_${SEGREDO}`,
    `wsms_${PREFIXO}_${SEGREDO.slice(1)}=`,
    ` wsms_${PREFIXO}_${SEGREDO}`,
  ])('não lê texto fora do formato: %p', (texto) => {
    expect(lerChaveApi(texto)).toBeNull();
  });

  it('não monta chave com prefixo ou segredo fora do formato', () => {
    expect(() => montarChaveApi('xyz', SEGREDO)).toThrow('fora do formato');
    expect(() => montarChaveApi(PREFIXO, 'curto')).toThrow('fora do formato');
  });
});

describe('ChaveApi', () => {
  it('cria ativa, com nome aparado, escopos e IPs', () => {
    const chave = nova({ ipsPermitidos: ['203.0.113.0/24'] });
    const props = chave.paraProps();
    expect(props.nome).toBe('Integração WABAZ');
    expect(props.escopos).toEqual(['PEDIDOS_LER', 'NUMEROS_COMPRAR']);
    expect(props.ipsPermitidos.paraTextos()).toEqual(['203.0.113.0/24']);
    expect(chave.id).toBe('c1');
    expect(chave.organizacaoId).toBe('o1');
    expect(chave.prefixo).toBe(PREFIXO);
    expect(chave.hashSegredo).toBe(HASH);
    expect(chave.criadaPorUsuarioId).toBe('u1');
    expect(chave.situacao).toBe('ATIVA');
    expect(chave.estaAtiva()).toBe(true);
    expect(chave.ipPermitido('203.0.113.9')).toBe(true);
    expect(chave.ipPermitido('198.51.100.7')).toBe(false);
  });

  it('valida nome, escopos, prefixo e hash', () => {
    expect(codigoDe(() => nova({ nome: ' a ' }))).toBe('VALIDACAO_ENTRADA_INVALIDA');
    expect(codigoDe(() => nova({ nome: 'x'.repeat(81) }))).toBe('VALIDACAO_ENTRADA_INVALIDA');
    expect(codigoDe(() => nova({ nome: 'x'.repeat(80) }))).toBe('SEM_ERRO');
    expect(codigoDe(() => nova({ escopos: [] }))).toBe('VALIDACAO_ENTRADA_INVALIDA');
    expect(codigoDe(() => nova({ escopos: ['PEDIDOS_LER', 'PEDIDOS_LER'] }))).toBe(
      'VALIDACAO_ENTRADA_INVALIDA',
    );
    expect(codigoDe(() => nova({ escopos: ['ADMIN'] }))).toBe('VALIDACAO_ENTRADA_INVALIDA');
    expect(codigoDe(() => nova({ ipsPermitidos: ['x'] }))).toBe('API_IPS_INVALIDOS');
    expect(() => nova({ prefixo: 'zz' })).toThrow('fora do formato');
    expect(() => nova({ hashSegredo: 'abc' })).toThrow('fora do formato');
  });

  it('confere escopos', () => {
    const chave = nova({ escopos: ['PEDIDOS_LER'] });
    expect(chave.temEscopo('PEDIDOS_LER')).toBe(true);
    expect(chave.escoposFaltantes(['PEDIDOS_LER'])).toEqual([]);
    expect(chave.escoposFaltantes(['NUMEROS_COMPRAR', 'PEDIDOS_LER'])).toEqual(['NUMEROS_COMPRAR']);
    expect(ehEscopoChaveApi('CARTEIRA_LER')).toBe(true);
    expect(ehEscopoChaveApi('carteira_ler')).toBe(false);
  });

  it('revoga uma vez só, guardando data e autor', () => {
    const chave = nova();
    const depois = new Date(T0.getTime() + 1000);
    chave.revogar('u2', T0);
    chave.revogar('u3', depois);
    expect(chave.situacao).toBe('REVOGADA');
    expect(chave.estaAtiva()).toBe(false);
    expect(chave.paraProps()).toMatchObject({ revogadaEm: T0, revogadaPorUsuarioId: 'u2' });
  });

  it('registra o uso no máximo uma vez por minuto (RF11)', () => {
    const chave = nova();
    expect(chave.deveRegistrarUso(T0)).toBe(true);
    chave.registrarUso(T0, '203.0.113.9');
    expect(chave.deveRegistrarUso(new Date(T0.getTime() + 59_999))).toBe(false);
    expect(chave.deveRegistrarUso(new Date(T0.getTime() + 60_000))).toBe(true);
    expect(chave.paraProps()).toMatchObject({ ultimoUsoEm: T0, ultimoUsoIp: '203.0.113.9' });
  });

  it('restaura sem revalidar e sem compartilhar a lista de escopos', () => {
    const props = nova().paraProps();
    const restaurada = ChaveApi.restaurar(props);
    expect(restaurada.paraProps()).toEqual(props);
    expect(restaurada.paraProps().escopos).not.toBe(props.escopos);
  });
});
