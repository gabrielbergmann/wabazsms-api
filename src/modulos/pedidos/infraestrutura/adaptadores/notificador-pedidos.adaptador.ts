import { Injectable } from '@nestjs/common';
import { CriarNotificacaoCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import type {
  NotificacaoPedido,
  NotificadorPedidosPorta,
} from '../../aplicacao/portas/notificador.porta';

/** Notificação no app (spec 003) para quem criou o pedido, deduplicada por tipo e pedido. */
@Injectable()
export class NotificadorPedidosAdaptador implements NotificadorPedidosPorta {
  constructor(private readonly criarNotificacao: CriarNotificacaoCasoDeUso) {}

  async notificar(notificacao: NotificacaoPedido): Promise<void> {
    await this.criarNotificacao.executar({
      organizacaoId: notificacao.organizacaoId,
      tipo: notificacao.tipo,
      titulo: notificacao.titulo,
      mensagem: notificacao.mensagem,
      link: `/pedidos/${notificacao.pedidoId}`,
      referencia: { tipo: 'pedido', id: notificacao.pedidoId },
      destinatarios: { usuarioIds: [notificacao.usuarioId] },
    });
  }
}
