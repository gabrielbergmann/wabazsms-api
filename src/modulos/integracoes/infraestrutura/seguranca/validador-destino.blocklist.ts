import { BlockList, isIP } from 'node:net';
import { Injectable } from '@nestjs/common';
import type { ValidadorDestinoPorta } from '../../aplicacao/portas/validador-destino.porta';

/** Faixas recusadas (spec 009, Endereços recusados), na ordem da spec. */
export const FAIXAS_IPV4_RECUSADAS: readonly (readonly [string, number])[] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

export const FAIXAS_IPV6_RECUSADAS: readonly (readonly [string, number])[] = [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
];

function listaRecusada(): BlockList {
  const lista = new BlockList();
  for (const [rede, prefixo] of FAIXAS_IPV4_RECUSADAS) lista.addSubnet(rede, prefixo, 'ipv4');
  for (const [rede, prefixo] of FAIXAS_IPV6_RECUSADAS) lista.addSubnet(rede, prefixo, 'ipv6');
  return lista;
}

/**
 * Validação de destino contra SSRF (RF18, RF27; ADR-006) com `node:net` `BlockList`. O
 * `BlockList` confere IPv4 mapeado em IPv6 (`::ffff:a.b.c.d` e `::ffff:7f00:1`) contra as
 * faixas IPv4. Texto que não é IP (inclusive com zona, `fe80::1%eth0`) é recusado: falha
 * fechada.
 */
@Injectable()
export class ValidadorDestinoBlockList implements ValidadorDestinoPorta {
  private readonly recusados = listaRecusada();

  enderecoProibido(ip: string): boolean {
    const versao = isIP(ip);
    if (versao === 0) return true;
    return this.recusados.check(ip, versao === 4 ? 'ipv4' : 'ipv6');
  }
}
