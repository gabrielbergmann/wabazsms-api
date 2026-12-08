import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import { hostDaUrl, rastreioAuditoria, webhookDaOrganizacao } from './visoes-integracoes';

export interface EntradaRemoverWebhook {
  organizacaoId: string;
  webhookId: string;
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * RF19: remove o webhook com as entregas e tentativas (cascade). Job já na fila encontra a
 * entrega apagada e termina sem enviar.
 */
@Injectable()
export class RemoverWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  executar(entrada: EntradaRemoverWebhook): Promise<void> {
    return this.transacao.emTransacao(async () => {
      const webhook = webhookDaOrganizacao(
        await this.webhooks.bloquearPorId(entrada.webhookId),
        entrada.organizacaoId,
      );
      await this.webhooks.remover(webhook.id);
      await this.auditoria.registrar({
        acao: 'integracoes.webhook_removido',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'webhook',
        recursoId: webhook.id,
        ...rastreioAuditoria(entrada),
        dados: { host: hostDaUrl(webhook.url) },
      });
    });
  }
}
