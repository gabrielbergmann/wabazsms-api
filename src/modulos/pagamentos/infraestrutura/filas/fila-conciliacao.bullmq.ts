import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { FilaConciliacaoPorta } from '../../aplicacao/portas/fila-conciliacao.porta';
import {
  FILA_PAGAMENTOS_CONCILIACAO,
  limparParaJobId,
  TAREFA_CONCILIAR_RECARGA,
  TAREFA_RECUPERAR_COBRANCA,
} from './filas-pagamentos';

/** Recorte da `Queue` do BullMQ usado aqui (facilita o teste com fila falsa). */
export interface FilaAdicionar {
  add(nome: string, dados: Record<string, unknown>, opcoes: JobsOptions): Promise<unknown>;
}

/**
 * Jobs da fila `pagamentos-conciliacao`. `conciliar-<referencia>-<origem>`: a mesma
 * notificação (mesmo `ts`) ou a mesma janela da varredura não duplica o job.
 */
@Injectable()
export class FilaConciliacaoBullmq implements FilaConciliacaoPorta {
  constructor(
    @InjectQueue(FILA_PAGAMENTOS_CONCILIACAO) private readonly fila: FilaAdicionar,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async conciliar(referenciaGateway: string, origem: string): Promise<void> {
    await this.fila.add(
      TAREFA_CONCILIAR_RECARGA,
      { referenciaGateway },
      { jobId: limparParaJobId(`conciliar-${referenciaGateway}-${origem}`) },
    );
  }

  async recuperarCobranca(recargaId: string, atrasoMs: number): Promise<void> {
    await this.fila.add(
      TAREFA_RECUPERAR_COBRANCA,
      { recargaId },
      {
        jobId: `recuperar-${recargaId}-${String(this.relogio.agora().getTime())}`,
        delay: Math.max(0, atrasoMs),
      },
    );
  }
}
