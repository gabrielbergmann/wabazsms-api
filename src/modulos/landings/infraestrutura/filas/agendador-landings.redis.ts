import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { AgendadorLandingsPorta } from '../../aplicacao/portas/agendador-landings.porta';
import { FILA_LANDINGS, TAREFA_AVISAR_VENCIMENTO, TAREFA_RETIRAR_LANDING } from './filas-landings';

/** Recorte da `Queue` do BullMQ usado aqui (facilita o teste com fila falsa). */
export interface FilaLandings {
  add(nome: string, dados: Record<string, unknown>, opcoes: JobsOptions): Promise<unknown>;
}

/**
 * Jobs atrasados por vencimento na fila `landings`, com `jobId` determinístico
 * (`<tarefa>-<landingId>-<venceEmMs>`): a renovação agenda jobs novos e os antigos rodam sem
 * efeito (o caso de uso compara o `venceEm`).
 */
@Injectable()
export class AgendadorLandingsBullmq implements AgendadorLandingsPorta {
  constructor(
    @InjectQueue(FILA_LANDINGS) private readonly fila: FilaLandings,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async agendarVencimento(landingId: string, venceEm: Date): Promise<void> {
    await this.fila.add(
      TAREFA_RETIRAR_LANDING,
      { landingId, venceEmMs: venceEm.getTime() },
      {
        jobId: `retirar-landing-${landingId}-${String(venceEm.getTime())}`,
        delay: this.atraso(venceEm),
        removeOnComplete: true,
      },
    );
  }

  async agendarAviso(landingId: string, venceEm: Date, avisarEm: Date): Promise<void> {
    await this.fila.add(
      TAREFA_AVISAR_VENCIMENTO,
      { landingId, venceEmMs: venceEm.getTime() },
      {
        jobId: `avisar-landing-${landingId}-${String(venceEm.getTime())}`,
        delay: this.atraso(avisarEm),
        removeOnComplete: true,
      },
    );
  }

  private atraso(em: Date): number {
    return Math.max(0, em.getTime() - this.relogio.agora().getTime());
  }
}
