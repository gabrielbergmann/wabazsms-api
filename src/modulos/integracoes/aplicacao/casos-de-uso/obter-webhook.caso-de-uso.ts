import { Inject, Injectable } from '@nestjs/common';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import { type WebhookVisao, visaoWebhook, webhookDaOrganizacao } from './visoes-integracoes';

/** RF19: um webhook da organização. */
@Injectable()
export class ObterWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
  ) {}

  async executar(entrada: { organizacaoId: string; webhookId: string }): Promise<WebhookVisao> {
    const webhook = webhookDaOrganizacao(
      await this.webhooks.buscarPorId(entrada.webhookId),
      entrada.organizacaoId,
    );
    return visaoWebhook(webhook);
  }
}
