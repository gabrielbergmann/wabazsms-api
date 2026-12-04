import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import { EnviarEmailCasoDeUso } from '../aplicacao/casos-de-uso/enviar-email.caso-de-uso';
import { MODELOS_EMAIL } from '../dominio/modelos-email';
import { FILA_NOTIFICACOES_EMAIL } from './fila-email.bullmq';

const tarefaEsquema = z.strictObject({
  modelo: z.enum(MODELOS_EMAIL),
  para: z.email(),
  parametros: z.record(z.string(), z.string()),
  sensiveisCifrados: z.string().min(1).nullable(),
});

/** Processador fino: valida o job e chama `EnviarEmailCasoDeUso` (RF-NOT-01). */
@Processor(FILA_NOTIFICACOES_EMAIL)
export class EnviarEmailProcessador extends WorkerHost {
  constructor(
    private readonly enviarEmail: EnviarEmailCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(EnviarEmailProcessador.name);
  }

  async process(tarefa: Pick<Job, 'id' | 'data'>): Promise<{ idMensagem: string }> {
    const idTarefa = tarefa.id ?? '';
    const dados = tarefaEsquema.parse(tarefa.data);
    const resultado = await this.enviarEmail.executar({ idTarefa, tarefa: dados });
    this.logger.info({ idTarefa, modelo: dados.modelo }, 'email enviado');
    return resultado;
  }
}
