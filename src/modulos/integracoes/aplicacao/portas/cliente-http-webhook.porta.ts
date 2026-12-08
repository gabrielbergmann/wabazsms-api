import type { ResultadoEnvioWebhook } from '../../dominio/entrega-webhook.entidade';

export const CLIENTE_HTTP_WEBHOOK = Symbol('CLIENTE_HTTP_WEBHOOK');

export interface EnvioWebhook {
  url: string;
  corpo: string;
  cabecalhos: Readonly<Record<string, string>>;
  tempoLimiteMs: number;
}

/**
 * `POST` do webhook (RF21, RF22, RF27): sem seguir redirecionamento, com tempo limite e com
 * cada endereço resolvido conferido antes de conectar. Nunca lança: falha vira resultado com
 * `erro` resumido (sem o corpo da resposta).
 */
export interface ClienteHttpWebhookPorta {
  enviar(envio: EnvioWebhook): Promise<ResultadoEnvioWebhook>;
}
