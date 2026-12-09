import type { WorkerHost } from '@nestjs/bullmq';

/**
 * Para de vez o worker de uma fila para o teste conferir os jobs e executá-los à mão
 * (`processador.process(job)`). `pause()` não basta: no BullMQ 6, o worker que já está na
 * espera bloqueante do Redis ainda move para ativo o próximo job que chega depois de pausado,
 * e o job some da fila (corrida que derruba o teste de vez em quando). `close()` encerra a
 * conexão bloqueante; o `app.close()` do fim do teste não fecha de novo.
 */
export async function pararWorker(processador: WorkerHost): Promise<void> {
  await processador.worker.close();
}
