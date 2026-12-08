export const NOTIFICADOR_INTEGRACOES = Symbol('NOTIFICADOR_INTEGRACOES');

export interface AvisoWebhookDesativado {
  organizacaoId: string;
  webhookId: string;
  url: string;
  falhasSeguidas: number;
  desativadoEm: Date;
}

/** Notificação `integracoes.webhook_desativado` para os Admins (RF24). */
export interface NotificadorIntegracoesPorta {
  webhookDesativado(aviso: AvisoWebhookDesativado): Promise<void>;
}
