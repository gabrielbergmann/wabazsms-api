import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import { ConciliarRecargaCasoDeUso } from '../../aplicacao/casos-de-uso/conciliar-recarga.caso-de-uso';
import { RecuperarCobrancaCasoDeUso } from '../../aplicacao/casos-de-uso/recuperar-cobranca.caso-de-uso';
import { VarrerRecargasPendentesCasoDeUso } from '../../aplicacao/casos-de-uso/varrer-recargas-pendentes.caso-de-uso';
import { ErroGatewayPix } from '../../dominio/pagamentos.erros';
import {
  FILA_PAGAMENTOS_CONCILIACAO,
  OPCOES_FILAS_PAGAMENTOS,
  type OpcoesFilasPagamentos,
  TAREFA_CONCILIAR_RECARGA,
  TAREFA_RECUPERAR_COBRANCA,
  TAREFA_VARRER_RECARGAS,
} from './filas-pagamentos';

/** Recorte da `Queue` do BullMQ para registrar o Job Scheduler. */
export interface FilaComAgendador {
  upsertJobScheduler(
    id: string,
    repeticao: { every: number },
    modelo: { name: string; opts?: { attempts: number } },
  ): Promise<unknown>;
}

export type TarefaFila = Pick<Job, 'name' | 'data' | 'id'>;

/** Job Scheduler `varrer-recargas-pendentes` (RF28). Idempotente. */
@Injectable()
export class AgendadorRotinasPagamentos implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(FILA_PAGAMENTOS_CONCILIACAO) private readonly fila: FilaComAgendador,
    @Inject(OPCOES_FILAS_PAGAMENTOS) private readonly opcoes: OpcoesFilasPagamentos,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Rotina periódica não repete por backoff: a próxima execução já é a nova tentativa.
    await this.fila.upsertJobScheduler(
      TAREFA_VARRER_RECARGAS,
      { every: this.opcoes.varreduraIntervaloSegundos * 1000 },
      { name: TAREFA_VARRER_RECARGAS, opts: { attempts: 1 } },
    );
  }
}

const dadosConciliacao = z.object({ referenciaGateway: z.string().min(1).max(200) });
const dadosRecuperacao = z.object({ recargaId: z.uuid() });

/**
 * Fila `pagamentos-conciliacao` (fluxos 4 e 5 da spec 004). Erro temporário do gateway
 * repete com o backoff da 001; erro definitivo (4xx, order de outra aplicação) não repete.
 */
@Processor(FILA_PAGAMENTOS_CONCILIACAO)
export class PagamentosProcessador extends WorkerHost {
  constructor(
    private readonly conciliar: ConciliarRecargaCasoDeUso,
    private readonly recuperar: RecuperarCobrancaCasoDeUso,
    private readonly varrer: VarrerRecargasPendentesCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(PagamentosProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<string> {
    try {
      return await this.executar(tarefa);
    } catch (erro) {
      if (erro instanceof ErroGatewayPix && !erro.temporario) {
        throw new UnrecoverableError(erro.message);
      }
      throw erro;
    }
  }

  private async executar(tarefa: TarefaFila): Promise<string> {
    switch (tarefa.name) {
      case TAREFA_CONCILIAR_RECARGA: {
        const { referenciaGateway } = dadosConciliacao.parse(tarefa.data);
        const resultado = await this.conciliar.executar({ referenciaGateway });
        if (resultado === 'DESCONHECIDA') {
          this.logger.warn({ referenciaGateway }, 'order sem recarga correspondente');
        } else {
          this.logger.info({ referenciaGateway, resultado }, 'recarga conciliada');
        }
        return resultado;
      }
      case TAREFA_RECUPERAR_COBRANCA:
        return this.recuperar.executar(dadosRecuperacao.parse(tarefa.data));
      case TAREFA_VARRER_RECARGAS: {
        const resultado = await this.varrer.executar();
        this.logger.info(resultado, 'varredura de recargas concluida');
        return `${String(resultado.conciliacoes)}/${String(resultado.recuperacoes)}`;
      }
      default:
        this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
        return 'IGNORADA';
    }
  }
}
