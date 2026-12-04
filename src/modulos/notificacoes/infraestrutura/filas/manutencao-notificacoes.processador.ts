import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { LimparNotificacoesAntigasCasoDeUso } from '../../aplicacao/casos-de-uso/limpar-notificacoes-antigas.caso-de-uso';

/** Fila própria, para não dividir a `manutencao` da 001 entre processadores (spec 003). */
export const FILA_NOTIFICACOES_MANUTENCAO = 'notificacoes-manutencao';
export const TAREFA_LIMPAR_NOTIFICACOES = 'limpar-notificacoes';

/** Recorte da `Queue` do BullMQ para registrar Job Schedulers. */
export interface FilaComAgendador {
  upsertJobScheduler(
    id: string,
    repeticao: { pattern: string; tz: string },
    modelo: { name: string },
  ): Promise<unknown>;
}

/** Job Scheduler diário da limpeza (RF27): 03:30 no horário de Brasília. Idempotente. */
@Injectable()
export class AgendadorManutencaoNotificacoes implements OnApplicationBootstrap {
  constructor(@InjectQueue(FILA_NOTIFICACOES_MANUTENCAO) private readonly fila: FilaComAgendador) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.fila.upsertJobScheduler(
      TAREFA_LIMPAR_NOTIFICACOES,
      { pattern: '30 3 * * *', tz: 'America/Sao_Paulo' },
      { name: TAREFA_LIMPAR_NOTIFICACOES },
    );
  }
}

@Processor(FILA_NOTIFICACOES_MANUTENCAO)
export class ManutencaoNotificacoesProcessador extends WorkerHost {
  constructor(
    private readonly limpar: LimparNotificacoesAntigasCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ManutencaoNotificacoesProcessador.name);
  }

  async process(tarefa: Pick<Job, 'name' | 'id'>): Promise<{ apagadas: number }> {
    if (tarefa.name !== TAREFA_LIMPAR_NOTIFICACOES) {
      this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
      return { apagadas: 0 };
    }
    const resultado = await this.limpar.executar();
    this.logger.info(resultado, 'notificacoes antigas apagadas');
    return resultado;
  }
}
