import type { PedidoEventoWebhook } from '../../dominio/corpo-evento-webhook';
import type {
  AutorChaveApi,
  FiltroPedidosPublicos,
  NivelPedidoPublico,
  PaginaPedidosPublicos,
  PedidoPublico,
  PrecoPublico,
} from '../contratos-publicos';

export const PEDIDOS_INTEGRACOES = Symbol('PEDIDOS_INTEGRACOES');

/**
 * Casos de uso de pedido da 006 usados pela API pública e pelos eventos de webhook. Os erros
 * da 006 (saldo, pedido não encontrado, regras de cancelamento) passam sem tradução.
 */
export interface PedidosIntegracoesPorta {
  /** `null` se o pedido não existir mais. */
  paraEvento(pedidoId: string): Promise<PedidoEventoWebhook | null>;
  criar(autor: AutorChaveApi, nivel: NivelPedidoPublico): Promise<PedidoPublico>;
  obter(organizacaoId: string, pedidoId: string): Promise<PedidoPublico>;
  listar(organizacaoId: string, filtro: FiltroPedidosPublicos): Promise<PaginaPedidosPublicos>;
  solicitarNovoSms(organizacaoId: string, pedidoId: string): Promise<PedidoPublico>;
  cancelar(autor: AutorChaveApi, pedidoId: string): Promise<PedidoPublico>;
  precos(): Promise<PrecoPublico[]>;
}
