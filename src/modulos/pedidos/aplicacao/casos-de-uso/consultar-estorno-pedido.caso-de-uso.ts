import { Inject, Injectable } from '@nestjs/common';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';

/** Quanto do pedido foi cobrado, estornado e ainda pode ser estornado. */
export interface SituacaoEstornoPedido {
  pedidoId: string;
  organizacaoId: string;
  capturado: Dinheiro;
  estornado: Dinheiro;
  estornavel: Dinheiro;
}

/**
 * Situação de estorno do pedido com a linha bloqueada (`FOR UPDATE`) na transação corrente
 * (spec 010, RF28): a administração valida o estorno manual antes de chamar o estorno, sem
 * corrida com outro estorno do mesmo pedido. `null` quando o pedido não existe.
 */
@Injectable()
export class ConsultarEstornoPedidoCasoDeUso {
  constructor(@Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio) {}

  async executar(entrada: { pedidoId: string }): Promise<SituacaoEstornoPedido | null> {
    const pedido = await this.pedidos.bloquearPorId(entrada.pedidoId);
    if (pedido === null) return null;
    return {
      pedidoId: pedido.id,
      organizacaoId: pedido.organizacaoId,
      capturado: pedido.valorCapturado,
      estornado: pedido.valorEstornado,
      estornavel: pedido.valorEstornavel,
    };
  }
}
