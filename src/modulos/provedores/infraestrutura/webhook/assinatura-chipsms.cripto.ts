import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { AssinaturaWebhookPorta } from '../../aplicacao/portas/assinatura-webhook.porta';

/**
 * `X-ChipSMS-Signature: sha256=<hex>` = HMAC-SHA256(segredo, `timestamp + "." + corpo bruto`),
 * comparado em tempo constante (RF15, RNF-07; guia da ChipSMS).
 */
@Injectable()
export class AssinaturaChipSmsCripto implements AssinaturaWebhookPorta {
  confere(dados: {
    corpoBruto: Uint8Array;
    timestamp: string;
    assinatura: string;
    segredo: string;
  }): boolean {
    const esperada = Buffer.from(
      `sha256=${createHmac('sha256', dados.segredo)
        .update(Buffer.concat([Buffer.from(`${dados.timestamp}.`, 'utf8'), dados.corpoBruto]))
        .digest('hex')}`,
      'utf8',
    );
    const recebida = Buffer.from(dados.assinatura, 'utf8');
    return esperada.length === recebida.length && timingSafeEqual(esperada, recebida);
  }
}
