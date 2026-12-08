import { Inject, Injectable } from '@nestjs/common';
import {
  ATIVACAO_WABA_REPOSITORIO,
  type AtivacaoWabaRepositorio,
} from '../portas/ativacao-waba.repositorio';
import { AGENDADOR_META, type AgendadorMetaPorta } from '../portas/agendador-meta.porta';

/**
 * Evento de pedido (número obtido, código, cancelamento, expiração, conclusão): enfileira o
 * próximo passo da ativação, se o pedido tiver uma em andamento. Quem decide é o
 * `AvancarAtivacaoWaba`, pelo estado gravado.
 */
@Injectable()
export class SinalizarAtivacaoPedidoCasoDeUso {
  constructor(
    @Inject(ATIVACAO_WABA_REPOSITORIO) private readonly ativacoes: AtivacaoWabaRepositorio,
    @Inject(AGENDADOR_META) private readonly agendador: AgendadorMetaPorta,
  ) {}

  async executar(entrada: { pedidoId: string }): Promise<boolean> {
    const ativacao = await this.ativacoes.buscarPorPedido(entrada.pedidoId);
    if (ativacao?.status !== 'EM_ANDAMENTO') return false;
    await this.agendador.avancarAtivacao(ativacao.id, ativacao.etapa);
    return true;
  }
}
