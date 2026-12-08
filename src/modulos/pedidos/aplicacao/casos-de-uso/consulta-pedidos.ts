import { Inject, Injectable } from '@nestjs/common';
import type { NivelPedido } from '../../dominio/nivel';
import type { StatusPedido } from '../../dominio/pedido.entidade';
import { periodoDosPedidos } from '../../dominio/periodo-pedidos';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { MontadorPedidos, type PedidoResumo } from './pedido-visao';

export interface EntradaListarPedidos {
  pagina: number;
  tamanho: number;
  status?: readonly StatusPedido[];
  nivel?: NivelPedido;
  usuarioId?: string;
  /** `AAAA-MM-DD`, dia de São Paulo. */
  de?: string;
  ate?: string;
}

export interface PaginaPedidosResumo {
  itens: PedidoResumo[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** Listagem comum ao app (RF23) e à plataforma (010). */
@Injectable()
export class ConsultaPedidos {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    private readonly montador: MontadorPedidos,
  ) {}

  async listar(
    organizacaoId: string | null,
    entrada: EntradaListarPedidos,
  ): Promise<PaginaPedidosResumo> {
    const periodo = periodoDosPedidos(entrada.de, entrada.ate);
    const pagina = await this.pedidos.listar({
      organizacaoId,
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
      ...periodo,
      ...(entrada.status === undefined || entrada.status.length === 0
        ? {}
        : { status: entrada.status }),
      ...(entrada.nivel === undefined ? {} : { nivel: entrada.nivel }),
      ...(entrada.usuarioId === undefined ? {} : { usuarioId: entrada.usuarioId }),
    });
    return {
      itens: await this.montador.resumos(pagina.itens),
      total: pagina.total,
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
    };
  }
}
