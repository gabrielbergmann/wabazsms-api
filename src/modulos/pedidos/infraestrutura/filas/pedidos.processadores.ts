import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import { EncerrarTentativaPedidoCasoDeUso } from '../../aplicacao/casos-de-uso/encerrar-tentativa-pedido.caso-de-uso';
import { ExpirarPedidoCasoDeUso } from '../../aplicacao/casos-de-uso/expirar-pedido.caso-de-uso';
import { LimparCodigosPedidosCasoDeUso } from '../../aplicacao/casos-de-uso/limpar-codigos-pedidos.caso-de-uso';
import { VarrerPedidosCasoDeUso } from '../../aplicacao/casos-de-uso/varrer-pedidos.caso-de-uso';
import {
  FILA_PEDIDOS_CICLO,
  FILA_PEDIDOS_MANUTENCAO,
  OPCOES_FILAS_PEDIDOS,
  type OpcoesFilasPedidos,
  TAREFA_EXPIRAR_PEDIDO,
  TAREFA_FIM_TENTATIVA,
  TAREFA_LIMPAR_CODIGOS_PEDIDOS,
  TAREFA_VARRER_PEDIDOS,
} from './filas-pedidos';

/** Recorte da `Queue` do BullMQ para registrar Job Schedulers. */
export interface FilaComAgendador {
  upsertJobScheduler(
    id: string,
    repeticao: { every: number } | { pattern: string; tz: string },
    modelo: { name: string; opts?: { attempts: number } },
  ): Promise<unknown>;
}

export type TarefaFila = Pick<Job, 'name' | 'data' | 'id'>;

/** Job Schedulers da varredura (RF31) e da limpeza de códigos (RF30). Idempotente. */
@Injectable()
export class AgendadorRotinasPedidos implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(FILA_PEDIDOS_MANUTENCAO) private readonly manutencao: FilaComAgendador,
    @Inject(OPCOES_FILAS_PEDIDOS) private readonly opcoes: OpcoesFilasPedidos,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Rotina periódica não repete por backoff: a próxima execução já é a nova tentativa.
    const unica = { attempts: 1 };
    await this.manutencao.upsertJobScheduler(
      TAREFA_VARRER_PEDIDOS,
      { every: this.opcoes.varreduraIntervaloSegundos * 1000 },
      { name: TAREFA_VARRER_PEDIDOS, opts: unica },
    );
    await this.manutencao.upsertJobScheduler(
      TAREFA_LIMPAR_CODIGOS_PEDIDOS,
      { pattern: '15 4 * * *', tz: 'America/Sao_Paulo' },
      { name: TAREFA_LIMPAR_CODIGOS_PEDIDOS, opts: unica },
    );
  }
}

const dadosFimTentativa = z.object({ pedidoId: z.uuid(), ordem: z.number().int().positive() });
const dadosExpiracao = z.object({ pedidoId: z.uuid() });

/** Fila `pedidos-ciclo`: fim de tentativa (RF14, RF15) e fim da janela (RF16). */
@Processor(FILA_PEDIDOS_CICLO)
export class CicloPedidosProcessador extends WorkerHost {
  constructor(
    private readonly encerrarTentativa: EncerrarTentativaPedidoCasoDeUso,
    private readonly expirar: ExpirarPedidoCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(CicloPedidosProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<string> {
    switch (tarefa.name) {
      case TAREFA_FIM_TENTATIVA:
        return this.encerrarTentativa.executar({
          ...dadosFimTentativa.parse(tarefa.data),
          origem: 'JOB',
        });
      case TAREFA_EXPIRAR_PEDIDO:
        return this.expirar.executar(dadosExpiracao.parse(tarefa.data));
      default:
        this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
        return 'IGNORADA';
    }
  }
}

/** Fila `pedidos-manutencao`: varredura (RF31) e limpeza de códigos (RF30). */
@Processor(FILA_PEDIDOS_MANUTENCAO)
export class ManutencaoPedidosProcessador extends WorkerHost {
  constructor(
    private readonly varrer: VarrerPedidosCasoDeUso,
    private readonly limpar: LimparCodigosPedidosCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ManutencaoPedidosProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<Record<string, number>> {
    if (tarefa.name === TAREFA_VARRER_PEDIDOS) {
      const resultado = await this.varrer.executar();
      this.logger.info({ ...resultado }, 'varredura de pedidos concluida');
      return { ...resultado };
    }
    if (tarefa.name === TAREFA_LIMPAR_CODIGOS_PEDIDOS) {
      const resultado = await this.limpar.executar();
      this.logger.info(resultado, 'codigos de pedidos apagados');
      return resultado;
    }
    this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
    return {};
  }
}
