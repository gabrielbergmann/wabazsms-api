import type { EventoPedido } from '../../dominio/evento-pedido';

export const EVENTO_PEDIDO_REPOSITORIO = Symbol('EVENTO_PEDIDO_REPOSITORIO');

/** Linha do tempo (RF22), só inserção. */
export interface EventoPedidoRepositorio {
  inserir(eventos: readonly EventoPedido[]): Promise<void>;
  /** Em ordem cronológica. */
  listarDoPedido(pedidoId: string): Promise<EventoPedido[]>;
}
