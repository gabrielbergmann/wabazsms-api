import { Inject, Injectable } from '@nestjs/common';
import type { AutorChaveApi, PedidoPublico } from '../contratos-publicos';
import {
  PEDIDOS_INTEGRACOES,
  type PedidosIntegracoesPorta,
} from '../portas/pedidos-integracoes.porta';

/** RF14 e RF16: cancelamento pela chave (auditoria da 006 com ator `CHAVE_API`). */
@Injectable()
export class CancelarPedidoPublicoCasoDeUso {
  constructor(@Inject(PEDIDOS_INTEGRACOES) private readonly pedidos: PedidosIntegracoesPorta) {}

  executar(entrada: { autor: AutorChaveApi; pedidoId: string }): Promise<PedidoPublico> {
    return this.pedidos.cancelar(entrada.autor, entrada.pedidoId);
  }
}
