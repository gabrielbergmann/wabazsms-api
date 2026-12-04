import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ValidadorAssinaturaMercadoPagoPorta } from '../../aplicacao/portas/validador-assinatura.porta';

/**
 * HMAC-SHA256 do manifesto com o segredo do webhook (`MERCADO_PAGO_WEBHOOK_SEGREDO`), em
 * hexadecimal, comparado em tempo constante (RF21). Sem segredo (Pix simulado), nada confere.
 */
export class ValidadorAssinaturaMercadoPagoCripto implements ValidadorAssinaturaMercadoPagoPorta {
  constructor(private readonly segredo: string | undefined) {}

  confere(manifesto: string, assinaturaHex: string): boolean {
    if (this.segredo === undefined) return false;
    const esperada = createHmac('sha256', this.segredo).update(manifesto).digest();
    const recebida = Buffer.from(assinaturaHex, 'hex');
    return recebida.length === esperada.length && timingSafeEqual(recebida, esperada);
  }
}
