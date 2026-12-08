export const AGENDADOR_WEBHOOKS = Symbol('AGENDADOR_WEBHOOKS');

/** Jobs da fila `webhooks-entrega` (spec 009, Entrega de webhooks). */
export interface AgendadorWebhooksPorta {
  /** `jobId` `entregar-webhook-<entregaId>`. */
  entregar(entregaId: string): Promise<void>;
  /** RF25: `jobId` `reenviar-webhook-<entregaId>-<n>`, ciclo novo de tentativas. */
  reenviar(entregaId: string, reenvio: number): Promise<void>;
}
