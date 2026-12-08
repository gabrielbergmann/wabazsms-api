import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import { AgendarSincronizacoesCasoDeUso } from '../../aplicacao/casos-de-uso/agendar-sincronizacoes.caso-de-uso';
import { AvancarAtivacaoWabaCasoDeUso } from '../../aplicacao/casos-de-uso/avancar-ativacao-waba.caso-de-uso';
import { ProcessarWebhookMetaCasoDeUso } from '../../aplicacao/casos-de-uso/processar-webhook-meta.caso-de-uso';
import { SincronizarBmCasoDeUso } from '../../aplicacao/casos-de-uso/sincronizar-bm.caso-de-uso';
import { VarrerAtivacoesPendentesCasoDeUso } from '../../aplicacao/casos-de-uso/varrer-ativacoes-pendentes.caso-de-uso';
import { lerEnvelopeWebhookMeta } from './envelope-webhook-meta';
import {
  FILA_META_ATIVACAO,
  FILA_META_SINCRONIZACAO,
  FILA_META_WEBHOOKS,
  OPCOES_FILAS_META,
  type OpcoesFilasMeta,
  TAREFA_AGENDAR_SINCRONIZACOES,
  TAREFA_AVANCAR_ATIVACAO,
  TAREFA_PROCESSAR_WEBHOOK,
  TAREFA_SINCRONIZAR_BM,
  TAREFA_VARRER_ATIVACOES,
} from './filas-meta';

/** Recorte da `Queue` do BullMQ para registrar Job Schedulers. */
export interface FilaComAgendador {
  upsertJobScheduler(
    id: string,
    repeticao: { every: number },
    modelo: { name: string; opts?: { attempts: number } },
  ): Promise<unknown>;
}

export type TarefaFila = Pick<Job, 'name' | 'data' | 'id'>;
type TarefaFalha = Pick<Job, 'name' | 'id' | 'attemptsMade'> & { opts: { attempts?: number } };

/** Job Schedulers da sincronização periódica (RF10) e da varredura das ativações. */
@Injectable()
export class AgendadorRotinasMeta implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(FILA_META_SINCRONIZACAO) private readonly sincronizacao: FilaComAgendador,
    @InjectQueue(FILA_META_ATIVACAO) private readonly ativacao: FilaComAgendador,
    @Inject(OPCOES_FILAS_META) private readonly opcoes: OpcoesFilasMeta,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Rotina periódica não repete por backoff: a próxima execução já é a nova tentativa.
    const unica = { attempts: 1 };
    await this.sincronizacao.upsertJobScheduler(
      TAREFA_AGENDAR_SINCRONIZACOES,
      { every: this.opcoes.sincronizacaoIntervaloMs },
      { name: TAREFA_AGENDAR_SINCRONIZACOES, opts: unica },
    );
    await this.ativacao.upsertJobScheduler(
      TAREFA_VARRER_ATIVACOES,
      { every: this.opcoes.varreduraIntervaloMs },
      { name: TAREFA_VARRER_ATIVACOES, opts: unica },
    );
  }
}

/** Dado inválido no job não melhora com nova tentativa: falha de vez. */
function lerDados<T>(esquema: z.ZodType<T>, tarefa: TarefaFila): T {
  const lido = esquema.safeParse(tarefa.data);
  if (!lido.success) throw new UnrecoverableError(`dados invalidos no job ${tarefa.name}`);
  return lido.data;
}

/** Registra a falha do job (os de sincronização e ativação não ficam guardados na fila). */
function registrarFalha(logger: PinoLogger, tarefa: TarefaFalha, erro: Error): void {
  logger.warn(
    {
      tarefa: tarefa.name,
      jobId: tarefa.id,
      tentativa: tarefa.attemptsMade,
      tentativas: tarefa.opts.attempts,
      erro: erro.name,
    },
    'job da meta falhou',
  );
}

const dadosSincronizacao = z.object({ bmId: z.uuid() });

/** Fila `meta-sincronizacao`: rotina periódica e sincronização de uma BM (RF09, RF10). */
@Processor(FILA_META_SINCRONIZACAO)
export class SincronizacaoMetaProcessador extends WorkerHost {
  constructor(
    private readonly agendar: AgendarSincronizacoesCasoDeUso,
    private readonly sincronizar: SincronizarBmCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(SincronizacaoMetaProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<string> {
    switch (tarefa.name) {
      case TAREFA_AGENDAR_SINCRONIZACOES: {
        const { enfileiradas } = await this.agendar.executar();
        return `ENFILEIRADAS:${String(enfileiradas)}`;
      }
      case TAREFA_SINCRONIZAR_BM:
        return this.sincronizar.executar(lerDados(dadosSincronizacao, tarefa));
      default:
        this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
        return 'IGNORADA';
    }
  }

  @OnWorkerEvent('failed')
  aoFalhar(tarefa: TarefaFalha, erro: Error): void {
    registrarFalha(this.logger, tarefa, erro);
  }
}

const dadosAtivacao = z.object({ ativacaoId: z.uuid() });

/** Fila `meta-ativacao`: próximo passo de uma ativação e varredura das paradas. */
@Processor(FILA_META_ATIVACAO)
export class AtivacaoMetaProcessador extends WorkerHost {
  constructor(
    private readonly avancar: AvancarAtivacaoWabaCasoDeUso,
    private readonly varrer: VarrerAtivacoesPendentesCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(AtivacaoMetaProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<string> {
    switch (tarefa.name) {
      case TAREFA_AVANCAR_ATIVACAO:
        return this.avancar.executar(lerDados(dadosAtivacao, tarefa));
      case TAREFA_VARRER_ATIVACOES: {
        const { reenfileiradas } = await this.varrer.executar();
        if (reenfileiradas > 0) this.logger.info({ reenfileiradas }, 'ativacoes reenfileiradas');
        return `REENFILEIRADAS:${String(reenfileiradas)}`;
      }
      default:
        this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
        return 'IGNORADA';
    }
  }

  @OnWorkerEvent('failed')
  aoFalhar(tarefa: TarefaFalha, erro: Error): void {
    registrarFalha(this.logger, tarefa, erro);
  }
}

const dadosWebhook = z.object({ corpo: z.unknown() });

/** Fila `meta-webhooks`: aplica as alterações do webhook (RF28). */
@Processor(FILA_META_WEBHOOKS)
export class WebhooksMetaProcessador extends WorkerHost {
  constructor(
    private readonly processar: ProcessarWebhookMetaCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(WebhooksMetaProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<{ aplicadas: number; ignoradas: number }> {
    if (tarefa.name !== TAREFA_PROCESSAR_WEBHOOK) {
      this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
      return { aplicadas: 0, ignoradas: 0 };
    }
    const { corpo } = lerDados(dadosWebhook, tarefa);
    const resultado = await this.processar.executar(lerEnvelopeWebhookMeta(corpo));
    this.logger.info({ jobId: tarefa.id, ...resultado }, 'webhook da meta processado');
    return resultado;
  }

  @OnWorkerEvent('failed')
  aoFalhar(tarefa: TarefaFalha, erro: Error): void {
    registrarFalha(this.logger, tarefa, erro);
  }
}
