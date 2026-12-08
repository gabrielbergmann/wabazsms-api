import { Injectable } from '@nestjs/common';
import { CriarNotificacaoCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import type {
  AvisoWebhookDesativado,
  NotificadorIntegracoesPorta,
} from '../../aplicacao/portas/notificador-integracoes.porta';

/**
 * Notificação `integracoes.webhook_desativado` (RF24) para quem gerencia integrações (Admins).
 * Uma por desativação: reativar e desativar de novo gera outra.
 */
@Injectable()
export class NotificadorIntegracoesAdaptador implements NotificadorIntegracoesPorta {
  constructor(private readonly criarNotificacao: CriarNotificacaoCasoDeUso) {}

  async webhookDesativado(aviso: AvisoWebhookDesativado): Promise<void> {
    const host = new URL(aviso.url).host;
    await this.criarNotificacao.executar({
      organizacaoId: aviso.organizacaoId,
      tipo: 'integracoes.webhook_desativado',
      titulo: 'Webhook desativado por falhas',
      mensagem: `O webhook para ${host} foi desativado depois de ${String(aviso.falhasSeguidas)} entregas seguidas sem sucesso. Corrija o endereço, reative o webhook e reenvie as entregas que falharam.`,
      link: `/integracoes/webhooks/${aviso.webhookId}`,
      referencia: { tipo: 'webhook', id: aviso.webhookId },
      destinatarios: { permissao: 'integracoes:gerenciar' },
      chaveDeduplicacao: `integracoes.webhook_desativado:${aviso.webhookId}:${aviso.desativadoEm.toISOString()}`,
    });
  }
}
