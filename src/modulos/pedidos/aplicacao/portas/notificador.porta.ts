export const NOTIFICADOR_PEDIDOS = Symbol('NOTIFICADOR_PEDIDOS');

export interface NotificacaoPedido {
  organizacaoId: string;
  usuarioId: string;
  pedidoId: string;
  tipo: 'pedido.codigo_recebido' | 'pedido.expirado';
  titulo: string;
  mensagem: string;
}

/** Notificação no app (spec 003) para quem criou o pedido; participa da transação. */
export interface NotificadorPedidosPorta {
  notificar(notificacao: NotificacaoPedido): Promise<void>;
}
