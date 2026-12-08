import { Injectable } from '@nestjs/common';
import {
  ConsultaPedidos,
  type EntradaListarPedidos,
  type PaginaPedidosResumo,
} from './consulta-pedidos';

/** RF23 (HU07): pedidos da organização ativa, do mais novo para o mais antigo. */
@Injectable()
export class ListarPedidosCasoDeUso {
  constructor(private readonly consulta: ConsultaPedidos) {}

  executar(
    entrada: EntradaListarPedidos & { organizacaoId: string },
  ): Promise<PaginaPedidosResumo> {
    return this.consulta.listar(entrada.organizacaoId, entrada);
  }
}
