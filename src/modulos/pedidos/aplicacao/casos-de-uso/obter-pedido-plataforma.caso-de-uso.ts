import { Inject, Injectable } from '@nestjs/common';
import { PedidosErros } from '../../dominio/pedidos.erros';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { MontadorPedidos, type PedidoDetalhe } from './pedido-visao';

/**
 * Detalhe do pedido de qualquer organização para a plataforma (spec 010, RF21). Traz os dados
 * completos; quem expõe (a administração) nunca devolve o código recebido (RNF04).
 */
@Injectable()
export class ObterPedidoPlataformaCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    private readonly montador: MontadorPedidos,
  ) {}

  async executar(entrada: { pedidoId: string }): Promise<PedidoDetalhe> {
    const pedido = await this.pedidos.buscarPorId(entrada.pedidoId);
    if (pedido === null) throw PedidosErros.naoEncontrado(entrada.pedidoId);
    return this.montador.detalhe(pedido);
  }
}
