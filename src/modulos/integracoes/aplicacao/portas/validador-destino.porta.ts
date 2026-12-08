export const VALIDADOR_DESTINO = Symbol('VALIDADOR_DESTINO');

/**
 * Faixas de endereço recusadas como destino de webhook (RF18, RF27): privadas, reservadas,
 * loopback, multicast e IPv4 mapeado nessas faixas. Texto que não é IP conta como proibido.
 */
export interface ValidadorDestinoPorta {
  enderecoProibido(ip: string): boolean;
}
