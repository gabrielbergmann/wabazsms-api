import { describe, expect, it } from '@jest/globals';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { ChaveIdempotenciaRepositorioMemoria } from '../../../../test/falsos/chave-idempotencia.repositorio.memoria';
import { ServicoIdempotencia } from '../../aplicacao/idempotencia/servico-idempotencia';
import {
  AgendadorManutencao,
  ManutencaoProcessador,
  TAREFA_LIMPAR_IDEMPOTENCIA,
} from './manutencao.processador';

const agora = new Date('2026-12-03T10:00:00Z');

function tarefa(nome: string): Pick<Job, 'name'> {
  return { name: nome };
}

describe('ManutencaoProcessador', () => {
  const logger = new PinoLogger({ pinoHttp: { level: 'silent' } });

  it('remove as chaves de idempotencia vencidas', async () => {
    const repositorio = new ChaveIdempotenciaRepositorioMemoria();
    const vencida = new Date(agora.getTime() - 1000);
    await repositorio.reservar(
      {
        id: 'r1',
        organizacaoId: 'o',
        chave: 'c',
        metodo: 'POST',
        rota: '/v1/x',
        hashRequisicao: 'h',
        criadoEm: vencida,
        travadaAte: vencida,
        expiraEm: vencida,
      },
      vencida,
    );
    const servico = new ServicoIdempotencia(
      repositorio,
      { gerar: () => 'id' },
      { agora: () => agora },
      { validadeHoras: 24, travaSegundos: 60 },
    );
    const processador = new ManutencaoProcessador(servico, logger);

    await expect(processador.process(tarefa(TAREFA_LIMPAR_IDEMPOTENCIA))).resolves.toEqual({
      removidas: 1,
    });
    await expect(processador.process(tarefa('outra'))).resolves.toEqual({ removidas: 0 });
  });
});

describe('AgendadorManutencao', () => {
  it('registra o Job Scheduler de hora em hora', async () => {
    const chamadas: unknown[][] = [];
    const fila = {
      upsertJobScheduler: (...argumentos: unknown[]) => {
        chamadas.push(argumentos);
        return Promise.resolve();
      },
    };
    await new AgendadorManutencao(fila).onApplicationBootstrap();
    expect(chamadas).toEqual([
      [TAREFA_LIMPAR_IDEMPOTENCIA, { every: 3_600_000 }, { name: TAREFA_LIMPAR_IDEMPOTENCIA }],
    ]);
  });
});
