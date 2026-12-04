import { Inject, Injectable } from '@nestjs/common';
import { ErroValidacao } from '../../../../compartilhado/dominio/erro-dominio';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';

const MAXIMO_PEDIDOS = 100;

/**
 * Custo total em reais (custo + custo adicional) das tentativas com número de cada pedido,
 * para o cálculo de margem (RF29). Pedido sem tentativa com número sai com `0n`.
 */
@Injectable()
export class ConsultarCustosPorPedidosCasoDeUso {
  constructor(@Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio) {}

  async executar(entrada: { pedidoIds: readonly string[] }): Promise<Record<string, bigint>> {
    if (entrada.pedidoIds.length > MAXIMO_PEDIDOS) {
      throw new ErroValidacao([
        { campo: 'pedidoIds', mensagem: `Envie no máximo ${String(MAXIMO_PEDIDOS)} pedidos.` },
      ]);
    }
    const unicos = [...new Set(entrada.pedidoIds)];
    const custos =
      unicos.length === 0
        ? new Map<string, bigint>()
        : await this.tentativas.custosPorPedidos(unicos);
    const resultado: Record<string, bigint> = {};
    for (const pedidoId of unicos) resultado[pedidoId] = custos.get(pedidoId) ?? 0n;
    return resultado;
  }
}
