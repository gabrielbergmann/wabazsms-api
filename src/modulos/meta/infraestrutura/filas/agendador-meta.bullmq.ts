import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import type { AgendadorMetaPorta } from '../../aplicacao/portas/agendador-meta.porta';
import {
  FILA_META_ATIVACAO,
  FILA_META_SINCRONIZACAO,
  FILA_META_WEBHOOKS,
  TAREFA_AVANCAR_ATIVACAO,
  TAREFA_PROCESSAR_WEBHOOK,
  TAREFA_SINCRONIZAR_BM,
} from './filas-meta';

/** Recorte da `Queue` do BullMQ usado aqui (facilita o teste com fila falsa). */
export interface FilaMeta {
  add(nome: string, dados: Record<string, unknown>, opcoes: JobsOptions): Promise<unknown>;
}

/**
 * Sincronização e ativação apagam o job ao terminar, com sucesso ou falha: o `jobId` só
 * deduplica enquanto o job espera ou roda, e a próxima rodada (rotina, evento ou varredura)
 * nunca é barrada por um job antigo guardado com o mesmo id.
 */
const SEM_RETENCAO = { removeOnComplete: true, removeOnFail: true } as const;

/** Jobs das filas da Meta (spec 007): `jobId` determinístico, sem `:`. */
@Injectable()
export class AgendadorMetaBullmq implements AgendadorMetaPorta {
  constructor(
    @InjectQueue(FILA_META_SINCRONIZACAO) private readonly sincronizacao: FilaMeta,
    @InjectQueue(FILA_META_ATIVACAO) private readonly ativacao: FilaMeta,
    @InjectQueue(FILA_META_WEBHOOKS) private readonly webhooks: FilaMeta,
  ) {}

  async sincronizarBm(bmId: string, ativacaoId?: string): Promise<void> {
    // Outro erro que não de token: 3 tentativas, exponencial a partir de 30 s (spec 007).
    await this.sincronizacao.add(
      TAREFA_SINCRONIZAR_BM,
      { bmId },
      {
        jobId: `sincronizar-bm-${bmId}${ativacaoId === undefined ? '' : `-${ativacaoId}`}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 30_000 },
        ...SEM_RETENCAO,
      },
    );
  }

  async avancarAtivacao(ativacaoId: string, etapa: string, atrasoMs = 0): Promise<void> {
    // A repetição de chamada à Meta é decidida pelo caso de uso (RF21); estas tentativas
    // cobrem só falha de infraestrutura (banco, Redis).
    await this.ativacao.add(
      TAREFA_AVANCAR_ATIVACAO,
      { ativacaoId },
      {
        jobId: `ativacao-${ativacaoId}-${etapa}`,
        delay: Math.max(0, atrasoMs),
        attempts: 3,
        ...SEM_RETENCAO,
      },
    );
  }

  async processarWebhook(resumo: string, corpo: unknown): Promise<void> {
    await this.webhooks.add(
      TAREFA_PROCESSAR_WEBHOOK,
      { corpo },
      { jobId: `meta-webhook-${resumo}` },
    );
  }
}
