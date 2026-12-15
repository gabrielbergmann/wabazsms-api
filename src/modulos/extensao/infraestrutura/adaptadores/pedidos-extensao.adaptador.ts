import { Injectable } from '@nestjs/common';
import { ListarPedidosCasoDeUso } from '../../../pedidos/aplicacao/casos-de-uso/listar-pedidos.caso-de-uso';
import {
  type PedidoExtensao,
  type PedidosExtensaoPorta,
  STATUS_PEDIDO_EXTENSAO,
} from '../../aplicacao/portas/pedidos-extensao.porta';

/** Pedidos abertos pela listagem da 006, reduzidos aos seis campos da extensão (RF13). */
@Injectable()
export class PedidosExtensaoAdaptador implements PedidosExtensaoPorta {
  constructor(private readonly listarPedidos: ListarPedidosCasoDeUso) {}

  async listarAbertos(organizacaoId: string, maximo: number): Promise<PedidoExtensao[]> {
    const { itens } = await this.listarPedidos.executar({
      organizacaoId,
      status: STATUS_PEDIDO_EXTENSAO,
      pagina: 1,
      tamanho: maximo,
    });
    return itens.flatMap(({ dados }) => {
      const status = STATUS_PEDIDO_EXTENSAO.find((aceito) => aceito === dados.status);
      if (status === undefined) return [];
      return [
        {
          id: dados.id,
          numeroTelefone: dados.numeroTelefone,
          status,
          codigoRecebido: dados.codigoRecebido,
          codigoRecebidoEm: dados.codigoRecebidoEm,
          janelaExpiraEm: dados.janelaExpiraEm,
        },
      ];
    });
  }
}
