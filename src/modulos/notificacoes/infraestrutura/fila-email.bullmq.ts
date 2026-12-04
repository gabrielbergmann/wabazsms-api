import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import type { FilaEmailPorta, TarefaEmail } from '../aplicacao/portas/fila-email.porta';

export const FILA_NOTIFICACOES_EMAIL = 'notificacoes-email';
const UMA_HORA_SEGUNDOS = 3600;

/** O pedaço da `Queue` do BullMQ que este adaptador usa (facilita o teste sem Redis). */
export interface FilaQueAdiciona {
  add(nome: string, dados: TarefaEmail, opcoes: JobsOptions): Promise<unknown>;
}

/** Fila `notificacoes-email`: 5 tentativas com backoff exponencial (opções padrão da 001). */
@Injectable()
export class FilaEmailBullmq implements FilaEmailPorta {
  constructor(@InjectQueue(FILA_NOTIFICACOES_EMAIL) private readonly fila: FilaQueAdiciona) {}

  async adicionar(idTarefa: string, tarefa: TarefaEmail): Promise<void> {
    await this.fila.add(tarefa.modelo, tarefa, {
      jobId: idTarefa,
      attempts: 5,
      removeOnComplete: { age: UMA_HORA_SEGUNDOS },
    });
  }
}
