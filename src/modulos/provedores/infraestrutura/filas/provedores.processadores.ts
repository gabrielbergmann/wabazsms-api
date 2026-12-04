import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { z } from 'zod';
import { AtualizarOfertasCasoDeUso } from '../../aplicacao/casos-de-uso/atualizar-ofertas.caso-de-uso';
import { AtualizarSaldosCasoDeUso } from '../../aplicacao/casos-de-uso/atualizar-saldos.caso-de-uso';
import { CancelarTentativaCasoDeUso } from '../../aplicacao/casos-de-uso/cancelar-tentativa.caso-de-uso';
import { ConcluirTentativaCasoDeUso } from '../../aplicacao/casos-de-uso/concluir-tentativa.caso-de-uso';
import { ConsultarEstadoTentativaCasoDeUso } from '../../aplicacao/casos-de-uso/consultar-estado-tentativa.caso-de-uso';
import { LimparCodigosAntigosCasoDeUso } from '../../aplicacao/casos-de-uso/limpar-codigos-antigos.caso-de-uso';
import { VarrerTentativasCasoDeUso } from '../../aplicacao/casos-de-uso/varrer-tentativas.caso-de-uso';
import { MOTIVOS_ENCERRAMENTO } from '../../dominio/tentativa.entidade';
import {
  FILA_PROVEDORES_CONSULTA,
  FILA_PROVEDORES_MANUTENCAO,
  FILA_PROVEDORES_OFERTAS,
  FILA_PROVEDORES_SALDO,
  OPCOES_FILAS_PROVEDORES,
  type OpcoesFilasProvedores,
  TAREFA_ATUALIZAR_OFERTAS,
  TAREFA_ATUALIZAR_SALDOS,
  TAREFA_CANCELAR_TENTATIVA,
  TAREFA_CONCLUIR_TENTATIVA,
  TAREFA_CONSULTAR_TENTATIVA,
  TAREFA_LIMPAR_CODIGOS,
  TAREFA_VARRER_TENTATIVAS,
} from './filas-provedores';

/** Recorte da `Queue` do BullMQ para registrar Job Schedulers. */
export interface FilaComAgendador {
  upsertJobScheduler(
    id: string,
    repeticao: { every: number } | { pattern: string; tz: string },
    modelo: { name: string; opts?: { attempts: number } },
  ): Promise<unknown>;
}

export type TarefaFila = Pick<Job, 'name' | 'data' | 'id'>;

const UM_MINUTO_MS = 60_000;

/** Job Schedulers das rotinas periódicas do módulo (fluxos 5, 6 e 9). Idempotente. */
@Injectable()
export class AgendadorRotinasProvedores implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(FILA_PROVEDORES_OFERTAS) private readonly ofertas: FilaComAgendador,
    @InjectQueue(FILA_PROVEDORES_SALDO) private readonly saldo: FilaComAgendador,
    @InjectQueue(FILA_PROVEDORES_MANUTENCAO) private readonly manutencao: FilaComAgendador,
    @Inject(OPCOES_FILAS_PROVEDORES) private readonly opcoes: OpcoesFilasProvedores,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Rotina periódica não repete por backoff: a próxima execução já é a nova tentativa.
    const unica = { attempts: 1 };
    await this.ofertas.upsertJobScheduler(
      TAREFA_ATUALIZAR_OFERTAS,
      { every: this.opcoes.ofertasIntervaloSegundos * 1000 },
      { name: TAREFA_ATUALIZAR_OFERTAS, opts: unica },
    );
    await this.saldo.upsertJobScheduler(
      TAREFA_ATUALIZAR_SALDOS,
      { every: this.opcoes.saldoIntervaloSegundos * 1000 },
      { name: TAREFA_ATUALIZAR_SALDOS, opts: unica },
    );
    await this.manutencao.upsertJobScheduler(
      TAREFA_VARRER_TENTATIVAS,
      { every: UM_MINUTO_MS },
      { name: TAREFA_VARRER_TENTATIVAS, opts: unica },
    );
    await this.manutencao.upsertJobScheduler(
      TAREFA_LIMPAR_CODIGOS,
      { pattern: '0 4 * * *', tz: 'America/Sao_Paulo' },
      { name: TAREFA_LIMPAR_CODIGOS },
    );
  }
}

const dadosConsulta = z.object({
  tentativaId: z.uuid(),
  sequencia: z.number().int().nonnegative().nullable(),
});
const dadosCancelamento = z.object({ tentativaId: z.uuid(), motivo: z.enum(MOTIVOS_ENCERRAMENTO) });
const dadosConclusao = z.object({ tentativaId: z.uuid() });
const dadosSaldo = z.object({ codigo: z.string().optional() }).catch({});

/** Fila `provedores-consulta`: consulta, cancelamento e conclusão por tentativa (fluxos 2 a 4). */
@Processor(FILA_PROVEDORES_CONSULTA)
export class ConsultaProvedoresProcessador extends WorkerHost {
  constructor(
    private readonly consultar: ConsultarEstadoTentativaCasoDeUso,
    private readonly cancelar: CancelarTentativaCasoDeUso,
    private readonly concluir: ConcluirTentativaCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ConsultaProvedoresProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<string> {
    switch (tarefa.name) {
      case TAREFA_CONSULTAR_TENTATIVA:
        return this.consultar.executar(dadosConsulta.parse(tarefa.data));
      case TAREFA_CANCELAR_TENTATIVA: {
        const dados = dadosCancelamento.parse(tarefa.data);
        const { resultado } = await this.cancelar.executar({ ...dados, emSegundoPlano: true });
        return resultado;
      }
      case TAREFA_CONCLUIR_TENTATIVA: {
        const dados = dadosConclusao.parse(tarefa.data);
        const { resultado } = await this.concluir.executar({ ...dados, emSegundoPlano: true });
        return resultado;
      }
      default:
        this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
        return 'IGNORADA';
    }
  }
}

/** Fila `provedores-ofertas` (fluxo 5). */
@Processor(FILA_PROVEDORES_OFERTAS)
export class OfertasProvedoresProcessador extends WorkerHost {
  constructor(private readonly atualizar: AtualizarOfertasCasoDeUso) {
    super();
  }

  async process(): Promise<{ atualizados: string[]; falhas: string[] }> {
    return this.atualizar.executar();
  }
}

/** Fila `provedores-saldo` (fluxo 6); `{ codigo }` vem da atualização manual (010). */
@Processor(FILA_PROVEDORES_SALDO)
export class SaldoProvedoresProcessador extends WorkerHost {
  constructor(private readonly atualizar: AtualizarSaldosCasoDeUso) {
    super();
  }

  async process(tarefa: TarefaFila): Promise<number> {
    const dados = dadosSaldo.parse(tarefa.data ?? {});
    const atualizados = await this.atualizar.executar(
      dados.codigo === undefined ? {} : { codigo: dados.codigo },
    );
    return atualizados.length;
  }
}

/** Fila `provedores-manutencao` (fluxo 9): varredura e limpeza de códigos (RF30). */
@Processor(FILA_PROVEDORES_MANUTENCAO)
export class ManutencaoProvedoresProcessador extends WorkerHost {
  constructor(
    private readonly varrer: VarrerTentativasCasoDeUso,
    private readonly limpar: LimparCodigosAntigosCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ManutencaoProvedoresProcessador.name);
  }

  async process(tarefa: TarefaFila): Promise<Record<string, number>> {
    if (tarefa.name === TAREFA_VARRER_TENTATIVAS) {
      const resultado = await this.varrer.executar();
      this.logger.info({ ...resultado }, 'varredura de tentativas concluida');
      return { ...resultado };
    }
    if (tarefa.name === TAREFA_LIMPAR_CODIGOS) {
      const resultado = await this.limpar.executar();
      this.logger.info(resultado, 'codigos antigos apagados');
      return resultado;
    }
    this.logger.warn({ tarefa: tarefa.name, jobId: tarefa.id }, 'tarefa desconhecida ignorada');
    return {};
  }
}
