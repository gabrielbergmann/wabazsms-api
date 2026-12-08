import { Inject, Injectable } from '@nestjs/common';
import type { PedidoPublico } from '../contratos-publicos';
import {
  PEDIDOS_INTEGRACOES,
  type PedidosIntegracoesPorta,
} from '../portas/pedidos-integracoes.porta';

/** RF14: um pedido da organização da chave (de outra organização, 404 da 006). */
@Injectable()
export class ObterPedidoPublicoCasoDeUso {
  constructor(@Inject(PEDIDOS_INTEGRACOES) private readonly pedidos: PedidosIntegracoesPorta) {}

  executar(entrada: { organizacaoId: string; pedidoId: string }): Promise<PedidoPublico> {
    return this.pedidos.obter(entrada.organizacaoId, entrada.pedidoId);
  }
}
