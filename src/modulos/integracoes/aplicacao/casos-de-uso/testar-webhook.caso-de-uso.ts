import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { serializarCorpoEvento } from '../../dominio/corpo-evento-webhook';
import { EntregaWebhook } from '../../dominio/entrega-webhook.entidade';
import { IntegracoesErros } from '../../dominio/integracoes.erros';
import { EVENTO_TESTE_WEBHOOK } from '../../dominio/tipo-evento-webhook';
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
import { webhookDaOrganizacao } from './visoes-integracoes';

/** RF26: entrega do evento `webhook.teste` só para o webhook escolhido (ativo). */
@Injectable()
export class TestarWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(ENTREGA_WEBHOOK_REPOSITORIO) private readonly entregas: EntregaWebhookRepositorio,
    @Inject(AGENDADOR_WEBHOOKS) private readonly agendador: AgendadorWebhooksPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar(entrada: { organizacaoId: string; webhookId: string }): Promise<{ entregaId: string }> {
    return this.transacao.emTransacao(async () => {
      const webhook = webhookDaOrganizacao(
        await this.webhooks.buscarPorId(entrada.webhookId),
        entrada.organizacaoId,
      );
      if (!webhook.ativo) throw IntegracoesErros.webhookInativo();
      const agora = this.relogio.agora();
      const eventoId = this.geradorId.gerar();
      const entrega = EntregaWebhook.criar({
        id: this.geradorId.gerar(),
        organizacaoId: webhook.organizacaoId,
        webhookId: webhook.id,
        eventoId,
        eventoOrigem: `${EVENTO_TESTE_WEBHOOK}:${eventoId}`,
        tipoEvento: EVENTO_TESTE_WEBHOOK,
        corpo: serializarCorpoEvento({
          eventoId,
          organizacaoId: webhook.organizacaoId,
          criadoEm: agora,
          dados: { tipo: EVENTO_TESTE_WEBHOOK },
        }),
        agora,
      });
      await this.entregas.inserirSeNova(entrega);
      this.transacao.aposConfirmar(() => this.agendador.entregar(entrega.id));
      return { entregaId: entrega.id };
    });
  }
}
