import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import { ApagarLandingsVencidasCasoDeUso } from '../../aplicacao/casos-de-uso/apagar-landings-vencidas.caso-de-uso';
import { AvisarVencimentoLandingCasoDeUso } from '../../aplicacao/casos-de-uso/avisar-vencimento-landing.caso-de-uso';
import { VarrerLandingsCasoDeUso } from '../../aplicacao/casos-de-uso/varrer-landings.caso-de-uso';
import { VencerLandingCasoDeUso } from '../../aplicacao/casos-de-uso/vencer-landing.caso-de-uso';
import {
  FILA_LANDINGS,
  OPCOES_FILAS_LANDINGS,
  type OpcoesFilasLandings,
  TAREFA_AVISAR_VENCIMENTO,
  TAREFA_LIMPAR_LANDINGS,
  TAREFA_RETIRAR_LANDING,
  TAREFA_VARRER_LANDINGS,
} from './filas-landings';

/** Recorte da `Queue` do BullMQ para registrar Job Schedulers. */
export interface FilaComAgendador {
  upsertJobScheduler(
    id: string,
    repeticao: { every: number } | { pattern: string; tz: string },
    modelo: { name: string; opts?: { attempts: number } },
  ): Promise<unknown>;
}

export type TarefaFila = Pick<Job, 'name' | 'data' | 'id'>;

/** Agendadores `landings-varredura` e `landings-limpeza` (03:30 de São Paulo). Idempotente. */
@Injectable()
export class AgendadorRotinasLandings implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(FILA_LANDINGS) private readonly fila: FilaComAgendador,
    @Inject(OPCOES_FILAS_LANDINGS) private readonly opcoes: OpcoesFilasLandings,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Rotina periódica não repete por backoff: a próxima execução já é a nova tentativa.
    const unica = { attempts: 1 };
    await this.fila.upsertJobScheduler(
      TAREFA_VARRER_LANDINGS,
      { every: this.opcoes.varreduraMs },
      { name: TAREFA_VARRER_LANDINGS, opts: unica },
    );
    await this.fila.upsertJobScheduler(
      TAREFA_LIMPAR_LANDINGS,
      { pattern: '30 3 * * *', tz: 'America/Sao_Paulo' },
      { name: TAREFA_LIMPAR_LANDINGS, opts: unica },
    );
  }
}

const dadosVencimento = z.object({ landingId: z.uuid(), venceEmMs: z.number().int() });

/** Fila `landings`: retirada no vencimento (RF21), aviso (RF20), varredura e limpeza (RF22). */
@Processor(FILA_LANDINGS)
export class LandingsProcessador extends WorkerHost {
  constructor(
    private readonly vencer: VencerLandingCasoDeUso,
    private readonly avisar: AvisarVencimentoLandingCasoDeUso,
    private readonly varrer: VarrerLandingsCasoDeUso,
    private readonly apagarVencidas: ApagarLandingsVencidasCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(LandingsProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<Record<string, unknown>> {
    switch (tarefa.name) {
      case TAREFA_RETIRAR_LANDING: {
        const dados = dadosVencimento.parse(tarefa.data);
        const vencida = await this.vencer.executar({
          landingId: dados.landingId,
          venceEm: new Date(dados.venceEmMs),
        });
        return { vencida };
      }
      case TAREFA_AVISAR_VENCIMENTO: {
        const dados = dadosVencimento.parse(tarefa.data);
        const avisada = await this.avisar.executar({
          landingId: dados.landingId,
          venceEm: new Date(dados.venceEmMs),
        });
        return { avisada };
      }
      case TAREFA_VARRER_LANDINGS: {
        const resultado = await this.varrer.executar();
        this.logger.info({ ...resultado }, 'varredura de landings concluida');
        return { ...resultado };
      }
      case TAREFA_LIMPAR_LANDINGS: {
        const apagadas = await this.apagarVencidas.executar();
        this.logger.info({ apagadas }, 'landings vencidas apagadas');
        return { apagadas };
      }
      default:
        this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
        return {};
    }
  }
}
