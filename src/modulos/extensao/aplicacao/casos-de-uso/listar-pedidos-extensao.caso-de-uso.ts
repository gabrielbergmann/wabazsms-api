import { Inject, Injectable } from '@nestjs/common';
import {
  PEDIDOS_EXTENSAO,
  type PedidoExtensao,
  type PedidosExtensaoPorta,
} from '../portas/pedidos-extensao.porta';

/** Máximo de pedidos por leitura (RF12). */
export const MAXIMO_PEDIDOS_EXTENSAO = 50;

/** RF12 e RF13: pedidos com número à espera do código ou com o código já recebido. */
@Injectable()
export class ListarPedidosExtensaoCasoDeUso {
  constructor(@Inject(PEDIDOS_EXTENSAO) private readonly pedidos: PedidosExtensaoPorta) {}

  executar(entrada: { organizacaoId: string }): Promise<PedidoExtensao[]> {
    return this.pedidos.listarAbertos(entrada.organizacaoId, MAXIMO_PEDIDOS_EXTENSAO);
  }
}
