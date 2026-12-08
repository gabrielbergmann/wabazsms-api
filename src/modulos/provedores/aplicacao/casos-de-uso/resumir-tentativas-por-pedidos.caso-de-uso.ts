import { Inject, Injectable } from '@nestjs/common';
import { ErroValidacao } from '../../../../compartilhado/dominio/erro-dominio';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';

const MAXIMO_PEDIDOS = 100;

/** Tentativas de um pedido para a listagem da plataforma (spec 010, RF21). */
export interface TentativasDoPedidoResumo {
  tentativas: number;
  /** Custo + custo adicional (reais) das tentativas com número, como no RF29 da 005. */
  custoBrlCentavos: bigint;
  provedorFinal: { id: string; codigo: CodigoProvedor; nome: string } | null;
}

/**
 * Resumo das tentativas de até 100 pedidos (uma página da listagem) numa consulta: quantidade,
 * custo e o provedor da última tentativa. Pedido sem tentativa sai zerado e sem provedor.
 */
@Injectable()
export class ResumirTentativasPorPedidosCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
  ) {}

  async executar(entrada: {
    pedidoIds: readonly string[];
  }): Promise<Map<string, TentativasDoPedidoResumo>> {
    if (entrada.pedidoIds.length > MAXIMO_PEDIDOS) {
      throw new ErroValidacao([
        { campo: 'pedidoIds', mensagem: `Envie no máximo ${String(MAXIMO_PEDIDOS)} pedidos.` },
      ]);
    }
    const unicos = [...new Set(entrada.pedidoIds)];
    if (unicos.length === 0) return new Map();
    const [resumos, provedores] = await Promise.all([
      this.tentativas.resumirPorPedidos(unicos),
      this.provedores.listar(),
    ]);
    const porId = new Map(provedores.map((provedor) => [provedor.id, provedor]));
    return new Map(
      unicos.map((pedidoId) => {
        const resumo = resumos.get(pedidoId);
        const provedor = resumo === undefined ? undefined : porId.get(resumo.provedorFinalId);
        return [
          pedidoId,
          {
            tentativas: resumo?.tentativas ?? 0,
            custoBrlCentavos: resumo?.custoBrlCentavos ?? 0n,
            provedorFinal:
              provedor === undefined
                ? null
                : { id: provedor.id, codigo: provedor.codigo, nome: provedor.dados.nome },
          },
        ];
      }),
    );
  }
}
