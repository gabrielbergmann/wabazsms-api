export const VALIDADOR_ASSINATURA_MERCADO_PAGO = Symbol('VALIDADOR_ASSINATURA_MERCADO_PAGO');

/** HMAC-SHA256 do manifesto com o segredo do webhook, comparado em tempo constante (RF21). */
export interface ValidadorAssinaturaMercadoPagoPorta {
  /** `false` também quando o segredo não está configurado. */
  confere(manifesto: string, assinaturaHex: string): boolean;
}
