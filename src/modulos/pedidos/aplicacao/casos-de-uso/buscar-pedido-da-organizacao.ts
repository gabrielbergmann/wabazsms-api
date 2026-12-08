import type { Pedido } from '../../dominio/pedido.entidade';
import { PedidosErros } from '../../dominio/pedidos.erros';
import type { PedidoRepositorio } from '../portas/pedido.repositorio';

/** RF24: pedido de outra organização é 404, como se não existisse. */
export async function buscarPedidoDaOrganizacao(
  pedidos: PedidoRepositorio,
  organizacaoId: string,
  pedidoId: string,
): Promise<Pedido> {
  const pedido = await pedidos.buscarPorId(pedidoId);
  if (pedido?.organizacaoId !== organizacaoId) throw PedidosErros.naoEncontrado(pedidoId);
  return pedido;
}
