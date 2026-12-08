import { Inject, Injectable } from '@nestjs/common';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import { type WebhookVisao, visaoWebhook } from './visoes-integracoes';

/** RF19: webhooks da organização, sem segredo. */
@Injectable()
export class ListarWebhooksCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
  ) {}

  async executar(entrada: { organizacaoId: string }): Promise<WebhookVisao[]> {
    const webhooks = await this.webhooks.listar(entrada.organizacaoId);
    return webhooks.map(visaoWebhook);
  }
}
