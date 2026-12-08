/** Eventos que o Admin pode assinar (RF-API-04; spec 009, RF20). */
export const TIPOS_EVENTO_WEBHOOK = [
  'pedido.numero_obtido',
  'pedido.codigo_recebido',
  'pedido.cancelado',
  'pedido.expirado',
  'carteira.recarga_confirmada',
] as const;

export type TipoEventoWebhook = (typeof TIPOS_EVENTO_WEBHOOK)[number];

/** Evento do botão "testar" (RF26): não se assina, vai só para o webhook testado. */
export const EVENTO_TESTE_WEBHOOK = 'webhook.teste';

export const TIPOS_EVENTO_ENTREGA = [...TIPOS_EVENTO_WEBHOOK, EVENTO_TESTE_WEBHOOK] as const;

export type TipoEventoEntrega = (typeof TIPOS_EVENTO_ENTREGA)[number];

export function ehTipoEventoWebhook(valor: string): valor is TipoEventoWebhook {
  return (TIPOS_EVENTO_WEBHOOK as readonly string[]).includes(valor);
}

export const ehEventoDePedido = (tipo: TipoEventoEntrega): boolean => tipo.startsWith('pedido.');
