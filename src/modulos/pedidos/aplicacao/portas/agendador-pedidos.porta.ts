export const AGENDADOR_PEDIDOS = Symbol('AGENDADOR_PEDIDOS');

/** Jobs atrasados da fila `pedidos-ciclo` (BullMQ, `jobId` determinístico). */
export interface AgendadorPedidosPorta {
  /** Fim da tentativa `ordem` do pedido; `final` = prazo estendido (RF15). */
  agendarFimTentativa(pedidoId: string, ordem: number, em: Date, final?: boolean): Promise<void>;
  /** Fim da janela do pedido. */
  agendarExpiracao(pedidoId: string, em: Date): Promise<void>;
}
