import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { ServicoIdempotencia } from '../../aplicacao/idempotencia/servico-idempotencia';

export const FILA_MANUTENCAO = 'manutencao';
export const TAREFA_LIMPAR_IDEMPOTENCIA = 'limpar-chaves-idempotencia';
const UMA_HORA_MS = 3_600_000;

/** Recorte da `Queue` do BullMQ usado pelo agendador. */
export interface FilaAgendavel {
  upsertJobScheduler(
    id: string,
    repeticao: { every: number },
    modelo: { name: string },
  ): Promise<unknown>;
}

/** Registra o Job Scheduler da limpeza (idempotente: `upsertJobScheduler`). */
@Injectable()
export class AgendadorManutencao implements OnApplicationBootstrap {
  constructor(@InjectQueue(FILA_MANUTENCAO) private readonly fila: FilaAgendavel) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.fila.upsertJobScheduler(
      TAREFA_LIMPAR_IDEMPOTENCIA,
      { every: UMA_HORA_MS },
      { name: TAREFA_LIMPAR_IDEMPOTENCIA },
    );
  }
}

/** Fila `manutencao`: limpezas periódicas da infraestrutura compartilhada. */
@Processor(FILA_MANUTENCAO)
export class ManutencaoProcessador extends WorkerHost {
  constructor(
    private readonly idempotencia: ServicoIdempotencia,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ManutencaoProcessador.name);
  }

  async process(tarefa: Pick<Job, 'name'>): Promise<{ removidas: number }> {
    if (tarefa.name !== TAREFA_LIMPAR_IDEMPOTENCIA) {
      this.logger.warn({ tarefa: tarefa.name }, 'tarefa de manutencao desconhecida ignorada');
      return { removidas: 0 };
    }
    const removidas = await this.idempotencia.limparVencidas();
    this.logger.info({ removidas }, 'chaves de idempotencia vencidas removidas');
    return { removidas };
  }
}
