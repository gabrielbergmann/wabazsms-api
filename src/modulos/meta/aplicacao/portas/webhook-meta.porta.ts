export const ASSINATURA_WEBHOOK_META = Symbol('ASSINATURA_WEBHOOK_META');
export const DEDUPLICADOR_WEBHOOK_META = Symbol('DEDUPLICADOR_WEBHOOK_META');

/** HMAC do corpo bruto com o app secret (`X-Hub-Signature-256`) e comparações em tempo constante. */
export interface AssinaturaWebhookMetaPorta {
  confere(corpoBruto: Uint8Array, cabecalho: string | undefined): boolean;
  /** SHA-256 do corpo em hexadecimal: chave da deduplicação. */
  resumo(corpoBruto: Uint8Array): string;
  tokenConfere(recebido: string, esperado: string): boolean;
}

export interface DeduplicadorWebhookMetaPorta {
  /** `SET NX` com validade; falso se a entrega já foi vista (ADR-007). */
  marcarSeNova(resumo: string, ttlSegundos: number): Promise<boolean>;
  /** Desfaz a marca quando o enfileiramento falha: a Meta reenvia e a entrega não se perde. */
  esquecer(resumo: string): Promise<void>;
}
