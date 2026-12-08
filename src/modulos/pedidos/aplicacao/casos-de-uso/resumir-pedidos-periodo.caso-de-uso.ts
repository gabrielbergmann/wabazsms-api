import { Inject, Injectable } from '@nestjs/common';
import { STATUS_PEDIDO, type StatusPedido } from '../../dominio/pedido.entidade';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';

/** Pedidos criados no período, por status (painel da plataforma, spec 010, RF29). */
export interface ResumoPedidosPeriodo {
  total: number;
  porStatus: Record<StatusPedido, number>;
}

/** Conta os pedidos criados em `[inicio, fim)` por status, numa consulta agregada. */
@Injectable()
export class ResumirPedidosPeriodoCasoDeUso {
  constructor(@Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio) {}

  async executar(entrada: { inicio: Date; fim: Date }): Promise<ResumoPedidosPeriodo> {
    const contagem = await this.pedidos.contarPorStatus(entrada.inicio, entrada.fim);
    const porStatus = Object.fromEntries(
      STATUS_PEDIDO.map((status) => [status, contagem[status] ?? 0]),
    ) as Record<StatusPedido, number>;
    const total = STATUS_PEDIDO.reduce((soma, status) => soma + porStatus[status], 0);
    return { total, porStatus };
  }
}
