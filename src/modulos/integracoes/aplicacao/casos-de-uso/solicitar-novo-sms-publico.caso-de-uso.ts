import { Inject, Injectable } from '@nestjs/common';
import type { PedidoPublico } from '../contratos-publicos';
import {
  PEDIDOS_INTEGRACOES,
  type PedidosIntegracoesPorta,
} from '../portas/pedidos-integracoes.porta';

/** RF14: novo SMS ao mesmo número, pelas regras da 006. */
@Injectable()
export class SolicitarNovoSmsPublicoCasoDeUso {
  constructor(@Inject(PEDIDOS_INTEGRACOES) private readonly pedidos: PedidosIntegracoesPorta) {}

  executar(entrada: { organizacaoId: string; pedidoId: string }): Promise<PedidoPublico> {
    return this.pedidos.solicitarNovoSms(entrada.organizacaoId, entrada.pedidoId);
  }
}
