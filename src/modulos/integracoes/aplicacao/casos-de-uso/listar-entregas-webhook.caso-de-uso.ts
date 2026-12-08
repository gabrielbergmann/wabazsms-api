import { Inject, Injectable } from '@nestjs/common';
import type { EntregaWebhook, StatusEntregaWebhook } from '../../dominio/entrega-webhook.entidade';
import type { TipoEventoEntrega } from '../../dominio/tipo-evento-webhook';
import {
  ENTREGA_WEBHOOK_REPOSITORIO,
  type EntregaWebhookRepositorio,
} from '../portas/entrega-webhook.repositorio';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import { webhookDaOrganizacao } from './visoes-integracoes';

export interface EntradaListarEntregas {
  organizacaoId: string;
  webhookId: string;
  status?: StatusEntregaWebhook;
  tipoEvento?: TipoEventoEntrega;
  pagina: number;
  tamanho: number;
}

export interface PaginaEntregasWebhook {
  itens: EntregaWebhook[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** RF22 e HU06: entregas do webhook, mais recentes primeiro, com filtros. */
@Injectable()
export class ListarEntregasWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(ENTREGA_WEBHOOK_REPOSITORIO) private readonly entregas: EntregaWebhookRepositorio,
  ) {}

  async executar(entrada: EntradaListarEntregas): Promise<PaginaEntregasWebhook> {
    webhookDaOrganizacao(await this.webhooks.buscarPorId(entrada.webhookId), entrada.organizacaoId);
    const pagina = await this.entregas.listar({
      webhookId: entrada.webhookId,
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
      ...(entrada.status === undefined ? {} : { status: entrada.status }),
      ...(entrada.tipoEvento === undefined ? {} : { tipoEvento: entrada.tipoEvento }),
    });
    return { ...pagina, pagina: entrada.pagina, tamanho: entrada.tamanho };
  }
}
