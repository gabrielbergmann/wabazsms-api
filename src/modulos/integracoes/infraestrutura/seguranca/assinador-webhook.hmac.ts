import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { AssinadorWebhookPorta } from '../../aplicacao/portas/assinador-webhook.porta';

export const VERSAO_ASSINATURA = 'v1';

/**
 * `X-WabazSMS-Assinatura: v1=<hex>` (RF21, ADR-004): HMAC-SHA256, com o segredo do webhook
 * (texto completo, `whsec_` incluído), de `<timestamp>.<corpo exato>`.
 */
@Injectable()
export class AssinadorWebhookHmac implements AssinadorWebhookPorta {
  assinar(segredo: string, timestampSegundos: number, corpo: string): string {
    const hex = createHmac('sha256', segredo)
      .update(`${String(timestampSegundos)}.${corpo}`, 'utf8')
      .digest('hex');
    return `${VERSAO_ASSINATURA}=${hex}`;
  }
}
