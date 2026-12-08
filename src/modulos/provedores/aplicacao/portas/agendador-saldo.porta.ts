import type { CodigoProvedor } from '../../dominio/codigo-provedor';

export const AGENDADOR_SALDO = Symbol('AGENDADOR_SALDO');

/** Pedido avulso de leitura do saldo na fila `provedores-saldo` (fluxo 6; spec 010, RF09). */
export interface AgendadorSaldoPorta {
  solicitarAtualizacao(codigo: CodigoProvedor): Promise<void>;
}
