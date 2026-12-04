import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import type { JobsOptions, JobType } from 'bullmq';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { AgendadorTentativasPorta } from '../../aplicacao/portas/agendador-tentativas.porta';
import type { MotivoEncerramento } from '../../dominio/tentativa.entidade';
import {
  FILA_PROVEDORES_CONSULTA,
  TAREFA_CANCELAR_TENTATIVA,
  TAREFA_CONCLUIR_TENTATIVA,
  TAREFA_CONSULTAR_TENTATIVA,
} from './filas-provedores';

/** Recorte da `Queue` do BullMQ usado aqui (facilita o teste com fila falsa). */
export interface FilaConsulta {
  add(nome: string, dados: Record<string, unknown>, opcoes: JobsOptions): Promise<unknown>;
  getJobs(
    tipos: JobType[],
    inicio?: number,
    fim?: number,
  ): Promise<({ name: string; data: unknown } | undefined)[]>;
}

const PENDENTES: JobType[] = ['waiting', 'delayed', 'active', 'prioritized', 'waiting-children'];
const NOME_POR_TIPO = {
  consulta: TAREFA_CONSULTAR_TENTATIVA,
  cancelamento: TAREFA_CANCELAR_TENTATIVA,
  conclusao: TAREFA_CONCLUIR_TENTATIVA,
} as const;

/**
 * Jobs por tentativa na fila `provedores-consulta` (ADR-008). A cadeia de consultas usa
 * `consultar-<id>-<n>` (cada job agenda o próximo) e é removida ao concluir; consulta pedida
 * por webhook usa `consultar-<id>-webhook-<entrega>` e fica guardada para deduplicar.
 */
@Injectable()
export class AgendadorTentativasBullmq implements AgendadorTentativasPorta {
  constructor(
    @InjectQueue(FILA_PROVEDORES_CONSULTA) private readonly fila: FilaConsulta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async agendarConsulta(tentativaId: string, atrasoMs: number, sequencia: number): Promise<void> {
    await this.fila.add(
      TAREFA_CONSULTAR_TENTATIVA,
      { tentativaId, sequencia },
      {
        jobId: `consultar-${tentativaId}-${String(sequencia)}`,
        delay: Math.max(0, atrasoMs),
        removeOnComplete: true,
      },
    );
  }

  async agendarConsultaWebhook(tentativaId: string, entrega: string): Promise<void> {
    await this.fila.add(
      TAREFA_CONSULTAR_TENTATIVA,
      { tentativaId, sequencia: null },
      { jobId: `consultar-${tentativaId}-webhook-${limparParaJobId(entrega)}` },
    );
  }

  async agendarCancelamento(
    tentativaId: string,
    motivo: MotivoEncerramento,
    atrasoMs: number,
  ): Promise<void> {
    await this.fila.add(
      TAREFA_CANCELAR_TENTATIVA,
      { tentativaId, motivo },
      {
        jobId: `cancelar-${tentativaId}-${String(this.relogio.agora().getTime())}`,
        delay: Math.max(0, atrasoMs),
      },
    );
  }

  async agendarConclusao(tentativaId: string, atrasoMs: number): Promise<void> {
    await this.fila.add(
      TAREFA_CONCLUIR_TENTATIVA,
      { tentativaId },
      {
        jobId: `concluir-${tentativaId}-${String(this.relogio.agora().getTime())}`,
        delay: Math.max(0, atrasoMs),
      },
    );
  }

  async tentativasComJob(tipo: 'consulta' | 'cancelamento' | 'conclusao'): Promise<Set<string>> {
    const nome = NOME_POR_TIPO[tipo];
    const jobs = await this.fila.getJobs(PENDENTES, 0, -1);
    const ids = new Set<string>();
    for (const job of jobs) {
      if (job?.name !== nome || typeof job.data !== 'object' || job.data === null) continue;
      const tentativaId: unknown = Reflect.get(job.data, 'tentativaId');
      if (typeof tentativaId === 'string') ids.add(tentativaId);
    }
    return ids;
  }
}

/** Só letras, dígitos, `_` e `-` (sem `:`), até 100 caracteres. */
function limparParaJobId(valor: string): string {
  return valor.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 100);
}
