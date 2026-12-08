export const ASSINADOR_WEBHOOK = Symbol('ASSINADOR_WEBHOOK');

/** Assinatura do RF21 (ADR-004): `v1=` + HMAC-SHA256 hex de `<timestamp>.<corpo>`. */
export interface AssinadorWebhookPorta {
  assinar(segredo: string, timestampSegundos: number, corpo: string): string;
}
