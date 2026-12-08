import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../../aplicacao/opcoes-integracoes';
import type { AgendadorWebhooksPorta } from '../../aplicacao/portas/agendador-webhooks.porta';
import { FILA_WEBHOOKS_ENTREGA, TAREFA_ENTREGAR_WEBHOOK } from './filas-integracoes';

/** Recorte da `Queue` do BullMQ usado aqui (facilita o teste com fila falsa). */
export interface FilaWebhooks {
  add(nome: string, dados: Record<string, unknown>, opcoes: JobsOptions): Promise<unknown>;
}

/**
 * Jobs `entregar-webhook` (Design técnico, Entrega passos 1 e 4): até `WEBHOOKS_TENTATIVAS`
 * tentativas com espera exponencial a partir de `WEBHOOKS_ATRASO_INICIAL_MS` (30 s, 1, 2, 4,
 * 8, 16 e 32 min). O histórico fica nas tentativas gravadas: o job sai da fila ao terminar.
 */
@Injectable()
export class AgendadorWebhooksBullmq implements AgendadorWebhooksPorta {
  constructor(
    @InjectQueue(FILA_WEBHOOKS_ENTREGA) private readonly fila: FilaWebhooks,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
  ) {}

  async entregar(entregaId: string): Promise<void> {
    await this.adicionar(entregaId, `entregar-webhook-${entregaId}`);
  }

  async reenviar(entregaId: string, reenvio: number): Promise<void> {
    await this.adicionar(entregaId, `reenviar-webhook-${entregaId}-${String(reenvio)}`);
  }

  private async adicionar(entregaId: string, jobId: string): Promise<void> {
    await this.fila.add(
      TAREFA_ENTREGAR_WEBHOOK,
      { entregaId },
      {
        jobId,
        attempts: this.opcoes.webhooksTentativas,
        backoff: { type: 'exponential', delay: this.opcoes.webhooksAtrasoInicialMs },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }
}
