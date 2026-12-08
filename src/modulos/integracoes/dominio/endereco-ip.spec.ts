import { describe, expect, it } from '@jest/globals';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { faixaContem, lerEnderecoIp, lerFaixaIp } from './endereco-ip';
import { ListaIps, MAXIMO_IPS_PERMITIDOS } from './lista-ips.valor';

function codigoDe(acao: () => unknown): string {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDominio) return erro.codigo;
    throw erro;
  }
  return 'SEM_ERRO';
}

describe('lerEnderecoIp', () => {
  it('lê IPv4 e IPv6 em várias formas', () => {
    expect(lerEnderecoIp('203.0.113.10')).toEqual({ versao: 4, valor: 0xcb00710an });
    expect(lerEnderecoIp(' ::1 ')).toEqual({ versao: 6, valor: 1n });
    expect(lerEnderecoIp('::')).toEqual({ versao: 6, valor: 0n });
    expect(lerEnderecoIp('2001:DB8::1')?.valor).toBe(0x20010db8000000000000000000000001n);
    expect(lerEnderecoIp('1:2:3:4:5:6:7:8')?.valor).toBe(0x00010002000300040005000600070008n);
    expect(lerEnderecoIp('64:ff9b::192.0.2.33')?.valor).toBe(0x0064ff9b0000000000000000c0000221n);
    expect(lerEnderecoIp('1:2:3:4:5:6:1.2.3.4')?.versao).toBe(6);
  });

  it('IPv4 mapeado em IPv6 vira o IPv4', () => {
    expect(lerEnderecoIp('::ffff:127.0.0.1')).toEqual({ versao: 4, valor: 0x7f000001n });
    expect(lerEnderecoIp('::ffff:7f00:1')).toEqual({ versao: 4, valor: 0x7f000001n });
  });

  it.each([
    '',
    'abc',
    '256.1.1.1',
    '1.2.3',
    '01.2.3.4',
    '1::2::3',
    '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8:9',
    '1:2:3:4::5:6:7:8',
    '12345::1',
    '::1.2.3.256',
    '1.2.3.4::1',
    ':::',
  ])('recusa %p', (texto) => {
    expect(lerEnderecoIp(texto)).toBeNull();
  });
});

describe('lerFaixaIp e faixaContem', () => {
  it('lê CIDR e IP sozinho', () => {
    const faixa = lerFaixaIp('198.51.100.0/24');
    expect(faixa).toEqual({ versao: 4, rede: 0xc63364n, prefixo: 24 });
    expect(lerFaixaIp('::1')).toEqual({ versao: 6, rede: 1n, prefixo: 128 });
    expect(lerFaixaIp('0.0.0.0/0')).toEqual({ versao: 4, rede: 0n, prefixo: 0 });
  });

  it.each(['10.0.0.0/33', '10.0.0.0/x', '10.0.0.0/24/1', 'x/24', '::ffff:10.0.0.0/104', '::/129'])(
    'recusa %p',
    (texto) => {
      expect(lerFaixaIp(texto)).toBeNull();
    },
  );

  it('confere se o IP está na faixa e se a versão bate', () => {
    const faixa = lerFaixaIp('203.0.113.0/24');
    const dentro = lerEnderecoIp('203.0.113.200');
    const fora = lerEnderecoIp('198.51.100.7');
    const v6 = lerEnderecoIp('2001:db8::1');
    if (faixa === null || dentro === null || fora === null || v6 === null) throw new Error('ip');
    expect(faixaContem(faixa, dentro)).toBe(true);
    expect(faixaContem(faixa, fora)).toBe(false);
    expect(faixaContem(faixa, v6)).toBe(false);
  });
});

describe('ListaIps', () => {
  it('normaliza, tira repetição e permite só IPs da lista', () => {
    const lista = ListaIps.criar([' 203.0.113.0/24', '203.0.113.0/24', '2001:DB8::/32']);
    expect(lista.paraTextos()).toEqual(['203.0.113.0/24', '2001:db8::/32']);
    expect(lista.vazia).toBe(false);
    expect(lista.permite('203.0.113.9')).toBe(true);
    expect(lista.permite('::ffff:203.0.113.9')).toBe(true);
    expect(lista.permite('2001:db8:1::5')).toBe(true);
    expect(lista.permite('198.51.100.7')).toBe(false);
    expect(lista.permite('desconhecido')).toBe(false);
  });

  it('lista vazia aceita qualquer IP', () => {
    const lista = ListaIps.criar([]);
    expect(lista.vazia).toBe(true);
    expect(lista.permite('qualquer')).toBe(true);
  });

  it('recusa item inválido e mais de 20 itens', () => {
    expect(codigoDe(() => ListaIps.criar(['10.0.0.1', 'rede']))).toBe('API_IPS_INVALIDOS');
    const muitos = Array.from({ length: MAXIMO_IPS_PERMITIDOS + 1 }, (_, i) => `10.0.0.${i}`);
    expect(codigoDe(() => ListaIps.criar(muitos))).toBe('API_IPS_INVALIDOS');
    expect(codigoDe(() => ListaIps.criar(muitos.slice(1)))).toBe('SEM_ERRO');
  });
});
