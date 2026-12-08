import { Inject, Injectable } from '@nestjs/common';
import type { FiltroPedidosPublicos, PaginaPedidosPublicos } from '../contratos-publicos';
import {
  PEDIDOS_INTEGRACOES,
  type PedidosIntegracoesPorta,
} from '../portas/pedidos-integracoes.porta';

/** RF14: pedidos da organização da chave, paginados, por status, nível e período. */
@Injectable()
export class ListarPedidosPublicosCasoDeUso {
  constructor(@Inject(PEDIDOS_INTEGRACOES) private readonly pedidos: PedidosIntegracoesPorta) {}

  executar(entrada: {
    organizacaoId: string;
    filtro: FiltroPedidosPublicos;
  }): Promise<PaginaPedidosPublicos> {
    return this.pedidos.listar(entrada.organizacaoId, entrada.filtro);
  }
}
