import type { PedidoDaAtivacao } from '../../dominio/ativacao-waba.entidade';

export const PEDIDOS_CONSULTA = Symbol('PEDIDOS_CONSULTA');

export interface PedidoConsultado extends PedidoDaAtivacao {
  id: string;
  organizacaoId: string;
  usuarioId: string;
}

/** Lê o pedido pelo caso de uso exportado pela spec 006 (`ConsultarPedidoInterno`). */
export interface PedidosConsultaPorta {
  consultar(pedidoId: string): Promise<PedidoConsultado>;
}
