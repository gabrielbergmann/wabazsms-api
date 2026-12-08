import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import { EntregarWebhookCasoDeUso } from '../../aplicacao/casos-de-uso/entregar-webhook.caso-de-uso';
import { LimparEntregasAntigasCasoDeUso } from '../../aplicacao/casos-de-uso/limpar-entregas-antigas.caso-de-uso';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../../aplicacao/opcoes-integracoes';
import {
  CRON_LIMPEZA_WEBHOOKS,
  FILA_WEBHOOKS_ENTREGA,
  FUSO_LIMPEZA_WEBHOOKS,
  TAREFA_ENTREGAR_WEBHOOK,
  TAREFA_LIMPAR_ENTREGAS,
} from './filas-integracoes';

/** Recorte da `Queue` do BullMQ para registrar o Job Scheduler da limpeza. */
export interface FilaComAgendador {
  upsertJobScheduler(
    id: string,
    repeticao: { pattern: string; tz: string },
    modelo: { name: string; opts?: { attempts: number } },
  ): Promise<unknown>;
}

export type TarefaWebhook = Pick<Job, 'name' | 'data' | 'id' | 'attemptsMade'> & {
  opts: { attempts?: number };
};

/** Job Scheduler da limpeza diária (RNF05). */
@Injectable()
export class AgendadorRotinasWebhooks implements OnApplicationBootstrap {
  constructor(@InjectQueue(FILA_WEBHOOKS_ENTREGA) private readonly fila: FilaComAgendador) {}

  async onApplicationBootstrap(): Promise<void> {
    // Rotina diária não repete por backoff: a próxima execução já é a nova tentativa.
    await this.fila.upsertJobScheduler(
      TAREFA_LIMPAR_ENTREGAS,
      { pattern: CRON_LIMPEZA_WEBHOOKS, tz: FUSO_LIMPEZA_WEBHOOKS },
      { name: TAREFA_LIMPAR_ENTREGAS, opts: { attempts: 1 } },
    );
  }
}

const dadosEntrega = z.object({ entregaId: z.uuid() });

/**
 * Fila `webhooks-entrega` (Design técnico, Entrega passos 3 a 5). A tentativa do ciclo vem do
 * próprio job: `attemptsMade` conta as anteriores. Sem sucesso com tentativa sobrando, o caso de
 * uso lança e o BullMQ repete com a espera exponencial. A concorrência vem de
 * `WEBHOOKS_CONCORRENCIA` (integrador lento segura um worker até o tempo limite).
 */
@Processor(FILA_WEBHOOKS_ENTREGA)
export class WebhooksProcessador extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly entregar: EntregarWebhookCasoDeUso,
    private readonly limpar: LimparEntregasAntigasCasoDeUso,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(WebhooksProcessador.name);
  }

  /** O worker é criado na inicialização do módulo; aqui só ajusta a concorrência. */
  onApplicationBootstrap(): void {
    this.worker.concurrency = this.opcoes.webhooksConcorrencia;
  }

  async process(tarefa: TarefaWebhook): Promise<string> {
    switch (tarefa.name) {
      case TAREFA_ENTREGAR_WEBHOOK: {
        const lido = dadosEntrega.safeParse(tarefa.data);
        if (!lido.success) throw new UnrecoverableError(`dados invalidos no job ${tarefa.name}`);
        const tentativasDoCiclo = tarefa.opts.attempts ?? 1;
        return this.entregar.executar({
          entregaId: lido.data.entregaId,
          tentativaDoCiclo: Math.min(tarefa.attemptsMade + 1, tentativasDoCiclo),
          tentativasDoCiclo,
        });
      }
      case TAREFA_LIMPAR_ENTREGAS: {
        const apagadas = await this.limpar.executar();
        if (apagadas > 0) this.logger.info({ apagadas }, 'entregas de webhook antigas apagadas');
        return `APAGADAS:${String(apagadas)}`;
      }
      default:
        this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
        return 'IGNORADA';
    }
  }

  @OnWorkerEvent('failed')
  aoFalhar(tarefa: TarefaWebhook, erro: Error): void {
    this.logger.warn(
      {
        tarefa: tarefa.name,
        jobId: tarefa.id,
        tentativa: tarefa.attemptsMade,
        tentativas: tarefa.opts.attempts,
        erro: erro.name,
      },
      'job de webhook falhou',
    );
  }
}
