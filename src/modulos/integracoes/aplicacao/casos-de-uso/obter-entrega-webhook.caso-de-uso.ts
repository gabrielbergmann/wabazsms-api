import { Inject, Injectable } from '@nestjs/common';
import type {
  EntregaWebhook,
  TentativaEntregaWebhook,
} from '../../dominio/entrega-webhook.entidade';
import { IntegracoesErros } from '../../dominio/integracoes.erros';
import {
  ENTREGA_WEBHOOK_REPOSITORIO,
  type EntregaWebhookRepositorio,
} from '../portas/entrega-webhook.repositorio';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import { webhookDaOrganizacao } from './visoes-integracoes';

export interface EntregaComTentativas {
  entrega: EntregaWebhook;
  tentativas: TentativaEntregaWebhook[];
}

export interface EntradaEntregaWebhook {
  organizacaoId: string;
  webhookId: string;
  entregaId: string;
}

/** Entrega do webhook da organização, ou `WEBHOOK_ENTREGA_NAO_ENCONTRADA`. */
export async function entregaDoWebhook(
  webhooks: WebhookSaidaRepositorio,
  entrega: EntregaWebhook | null,
  entrada: EntradaEntregaWebhook,
): Promise<EntregaWebhook> {
  webhookDaOrganizacao(await webhooks.buscarPorId(entrada.webhookId), entrada.organizacaoId);
  if (entrega?.webhookId !== entrada.webhookId) throw IntegracoesErros.entregaNaoEncontrada();
  return entrega;
}

/** HU06: entrega com o corpo enviado e cada tentativa (status, duração, erro). */
@Injectable()
export class ObterEntregaWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(ENTREGA_WEBHOOK_REPOSITORIO) private readonly entregas: EntregaWebhookRepositorio,
  ) {}

  async executar(entrada: EntradaEntregaWebhook): Promise<EntregaComTentativas> {
    const entrega = await entregaDoWebhook(
      this.webhooks,
      await this.entregas.buscarPorId(entrada.entregaId),
      entrada,
    );
    return { entrega, tentativas: await this.entregas.tentativas(entrega.id) };
  }
}
