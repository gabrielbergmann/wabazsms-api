import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { AgendadorPedidosPorta } from '../../aplicacao/portas/agendador-pedidos.porta';
import { FILA_PEDIDOS_CICLO, TAREFA_EXPIRAR_PEDIDO, TAREFA_FIM_TENTATIVA } from './filas-pedidos';

/** Recorte da `Queue` do BullMQ usado aqui (facilita o teste com fila falsa). */
export interface FilaCiclo {
  add(nome: string, dados: Record<string, unknown>, opcoes: JobsOptions): Promise<unknown>;
}

/**
 * Jobs atrasados por pedido na fila `pedidos-ciclo` (ADR-008), com `jobId` determinístico: o
 * mesmo fim de tentativa ou expiração não é agendado duas vezes. O prazo estendido da última
 * tentativa (RF15) usa o sufixo `-final`, para não ser descartado pelo job que o agenda.
 */
@Injectable()
export class AgendadorPedidosBullmq implements AgendadorPedidosPorta {
  constructor(
    @InjectQueue(FILA_PEDIDOS_CICLO) private readonly fila: FilaCiclo,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async agendarFimTentativa(
    pedidoId: string,
    ordem: number,
    em: Date,
    final = false,
  ): Promise<void> {
    const sufixo = final ? '-final' : '';
    await this.fila.add(
      TAREFA_FIM_TENTATIVA,
      { pedidoId, ordem },
      {
        jobId: `fim-tentativa-${pedidoId}-${String(ordem)}${sufixo}`,
        delay: this.atraso(em),
        removeOnComplete: true,
      },
    );
  }

  async agendarExpiracao(pedidoId: string, em: Date): Promise<void> {
    await this.fila.add(
      TAREFA_EXPIRAR_PEDIDO,
      { pedidoId },
      { jobId: `expirar-pedido-${pedidoId}`, delay: this.atraso(em), removeOnComplete: true },
    );
  }

  private atraso(em: Date): number {
    return Math.max(0, em.getTime() - this.relogio.agora().getTime());
  }
}
