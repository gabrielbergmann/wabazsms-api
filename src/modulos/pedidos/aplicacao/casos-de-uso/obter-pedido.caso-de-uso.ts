import { Inject, Injectable } from '@nestjs/common';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { buscarPedidoDaOrganizacao } from './buscar-pedido-da-organizacao';
import { MontadorPedidos, type PedidoDetalhe } from './pedido-visao';

/** RF22 e RF24: o pedido da organização ativa com a linha do tempo. */
@Injectable()
export class ObterPedidoCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    private readonly montador: MontadorPedidos,
  ) {}

  async executar(entrada: { organizacaoId: string; pedidoId: string }): Promise<PedidoDetalhe> {
    const pedido = await buscarPedidoDaOrganizacao(
      this.pedidos,
      entrada.organizacaoId,
      entrada.pedidoId,
    );
    return this.montador.detalhe(pedido);
  }
}
