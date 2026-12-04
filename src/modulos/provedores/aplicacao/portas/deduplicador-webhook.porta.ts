export const DEDUPLICADOR_WEBHOOK = Symbol('DEDUPLICADOR_WEBHOOK');

/** Marca uma entrega de webhook como vista (Redis `SET NX`). */
export interface DeduplicadorWebhookPorta {
  /** `true` na primeira vez que a chave aparece dentro do prazo; `false` se repetida. */
  marcarSeNova(chave: string, ttlSegundos: number): Promise<boolean>;
}
