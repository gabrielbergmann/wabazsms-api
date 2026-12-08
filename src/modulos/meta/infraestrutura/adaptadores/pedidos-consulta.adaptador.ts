import { Injectable } from '@nestjs/common';
import { ConsultarPedidoInternoCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/consultar-pedido-interno.caso-de-uso';
import type {
  PedidoConsultado,
  PedidosConsultaPorta,
} from '../../aplicacao/portas/pedidos-consulta.porta';

/** Lê o pedido pelo caso de uso que a spec 006 exporta para a 007. */
@Injectable()
export class PedidosConsultaAdaptador implements PedidosConsultaPorta {
  constructor(private readonly consultarPedido: ConsultarPedidoInternoCasoDeUso) {}

  async consultar(pedidoId: string): Promise<PedidoConsultado> {
    const pedido = await this.consultarPedido.executar({ pedidoId });
    return {
      id: pedido.id,
      organizacaoId: pedido.organizacaoId,
      usuarioId: pedido.usuarioId,
      status: pedido.status,
      numeroTelefone: pedido.numeroTelefone,
      codigoRecebido: pedido.codigoRecebido,
      codigoRecebidoEm: pedido.codigoRecebidoEm,
    };
  }
}
