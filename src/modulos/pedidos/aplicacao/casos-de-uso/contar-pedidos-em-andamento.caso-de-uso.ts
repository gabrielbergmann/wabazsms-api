import { Inject, Injectable } from '@nestjs/common';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';

/** Pedidos `CRIADO` ou `AGUARDANDO_CODIGO` da organização (detalhe da plataforma, spec 010). */
@Injectable()
export class ContarPedidosEmAndamentoCasoDeUso {
  constructor(@Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio) {}

  executar(entrada: { organizacaoId: string }): Promise<number> {
    return this.pedidos.contarEmAndamento(entrada.organizacaoId);
  }
}
