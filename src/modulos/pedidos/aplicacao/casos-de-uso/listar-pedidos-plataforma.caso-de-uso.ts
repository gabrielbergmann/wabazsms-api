import { Injectable } from '@nestjs/common';
import {
  ConsultaPedidos,
  type EntradaListarPedidos,
  type PaginaPedidosResumo,
} from './consulta-pedidos';

/** Listagem da plataforma (rota na 010): a organização é filtro opcional. */
@Injectable()
export class ListarPedidosPlataformaCasoDeUso {
  constructor(private readonly consulta: ConsultaPedidos) {}

  executar(
    entrada: EntradaListarPedidos & { organizacaoId?: string },
  ): Promise<PaginaPedidosResumo> {
    return this.consulta.listar(entrada.organizacaoId ?? null, entrada);
  }
}
