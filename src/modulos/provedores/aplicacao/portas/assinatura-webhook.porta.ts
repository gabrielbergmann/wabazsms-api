export const ASSINATURA_WEBHOOK_CHIPSMS = Symbol('ASSINATURA_WEBHOOK_CHIPSMS');

/** Assinatura HMAC-SHA256 do webhook da ChipSMS (RF15, RNF-07). */
export interface AssinaturaWebhookPorta {
  confere(dados: {
    corpoBruto: Uint8Array;
    timestamp: string;
    assinatura: string;
    segredo: string;
  }): boolean;
}
