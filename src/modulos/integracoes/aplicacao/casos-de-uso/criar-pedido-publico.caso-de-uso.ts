import { Inject, Injectable } from '@nestjs/common';
import type { AutorChaveApi, NivelPedidoPublico, PedidoPublico } from '../contratos-publicos';
import {
  PEDIDOS_INTEGRACOES,
  type PedidosIntegracoesPorta,
} from '../portas/pedidos-integracoes.porta';

/**
 * RF13: compra pela chave com o caso de uso da 006, em nome do criador da chave (ADR-003). O
 * aviso de venda concluída faz parte do contrato da API pública; a ativação na WABA fica fora.
 */
@Injectable()
export class CriarPedidoPublicoCasoDeUso {
  constructor(@Inject(PEDIDOS_INTEGRACOES) private readonly pedidos: PedidosIntegracoesPorta) {}

  executar(entrada: { autor: AutorChaveApi; nivel: NivelPedidoPublico }): Promise<PedidoPublico> {
    return this.pedidos.criar(entrada.autor, entrada.nivel);
  }
}
