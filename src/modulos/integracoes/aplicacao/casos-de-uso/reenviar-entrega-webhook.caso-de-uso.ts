import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IntegracoesErros } from '../../dominio/integracoes.erros';
import {
  AGENDADOR_WEBHOOKS,
  type AgendadorWebhooksPorta,
} from '../portas/agendador-webhooks.porta';
import {
  ENTREGA_WEBHOOK_REPOSITORIO,
  type EntregaWebhookRepositorio,
} from '../portas/entrega-webhook.repositorio';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import { type EntradaEntregaWebhook, entregaDoWebhook } from './obter-entrega-webhook.caso-de-uso';

/**
 * RF25: mesma entrega, mesmo `eventoId` e mesmo corpo, novo ciclo de tentativas. Só com o
 * webhook ativo (`WEBHOOK_INATIVO`) e a entrega encerrada (`WEBHOOK_ENTREGA_EM_ANDAMENTO`).
 */
@Injectable()
export class ReenviarEntregaWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(ENTREGA_WEBHOOK_REPOSITORIO) private readonly entregas: EntregaWebhookRepositorio,
    @Inject(AGENDADOR_WEBHOOKS) private readonly agendador: AgendadorWebhooksPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar(entrada: EntradaEntregaWebhook): Promise<{ entregaId: string }> {
    return this.transacao.emTransacao(async () => {
      const entrega = await entregaDoWebhook(
        this.webhooks,
        await this.entregas.bloquearPorId(entrada.entregaId),
        entrada,
      );
      const webhook = await this.webhooks.buscarPorId(entrega.webhookId);
      if (webhook?.ativo !== true) throw IntegracoesErros.webhookInativo();
      const reenvio = entrega.reenviar(this.relogio.agora());
      await this.entregas.salvar(entrega);
      this.transacao.aposConfirmar(() => this.agendador.reenviar(entrega.id, reenvio));
      return { entregaId: entrega.id };
    });
  }
}
