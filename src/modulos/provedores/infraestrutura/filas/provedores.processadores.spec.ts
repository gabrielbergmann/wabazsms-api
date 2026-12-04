import { beforeEach, describe, expect, it } from '@jest/globals';
import { PinoLogger } from 'nestjs-pino';
import { AmbienteProvedores } from '../../../../../test/falsos/provedores.ambiente';
import { provedor, tentativa } from '../../../../../test/falsos/provedores.falsos';
import {
  TAREFA_ATUALIZAR_OFERTAS,
  TAREFA_ATUALIZAR_SALDOS,
  TAREFA_CANCELAR_TENTATIVA,
  TAREFA_CONCLUIR_TENTATIVA,
  TAREFA_CONSULTAR_TENTATIVA,
  TAREFA_LIMPAR_CODIGOS,
  TAREFA_VARRER_TENTATIVAS,
} from './filas-provedores';
import {
  AgendadorRotinasProvedores,
  ConsultaProvedoresProcessador,
  type FilaComAgendador,
  ManutencaoProvedoresProcessador,
  OfertasProvedoresProcessador,
  SaldoProvedoresProcessador,
} from './provedores.processadores';

const ID = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61';
const logger = (): PinoLogger => new PinoLogger({ pinoHttp: { level: 'silent' } });

class FilaFalsa implements FilaComAgendador {
  readonly agendados: unknown[][] = [];

  upsertJobScheduler(...argumentos: unknown[]): Promise<unknown> {
    this.agendados.push(argumentos);
    return Promise.resolve(null);
  }
}

describe('processadores das filas de provedores', () => {
  let amb: AmbienteProvedores;

  beforeEach(async () => {
    amb = new AmbienteProvedores();
    await amb.provedores.salvar(provedor('SMS24H'));
    await amb.tentativas.inserir(tentativa({ id: ID }));
  });

  it('registra os Job Schedulers das rotinas', async () => {
    const ofertas = new FilaFalsa();
    const saldo = new FilaFalsa();
    const manutencao = new FilaFalsa();
    await new AgendadorRotinasProvedores(ofertas, saldo, manutencao, {
      ofertasIntervaloSegundos: 60,
      saldoIntervaloSegundos: 600,
    }).onApplicationBootstrap();
    expect(ofertas.agendados).toEqual([
      [
        TAREFA_ATUALIZAR_OFERTAS,
        { every: 60_000 },
        { name: TAREFA_ATUALIZAR_OFERTAS, opts: { attempts: 1 } },
      ],
    ]);
    expect(saldo.agendados[0]?.[1]).toEqual({ every: 600_000 });
    expect(manutencao.agendados.map((item) => item[0])).toEqual([
      TAREFA_VARRER_TENTATIVAS,
      TAREFA_LIMPAR_CODIGOS,
    ]);
    expect(manutencao.agendados[1]?.[1]).toEqual({ pattern: '0 4 * * *', tz: 'America/Sao_Paulo' });
  });

  it('fila de consulta despacha consulta, cancelamento e conclusão', async () => {
    const processador = new ConsultaProvedoresProcessador(
      amb.consultarEstado,
      amb.cancelar,
      amb.concluir,
      logger(),
    );
    expect(
      await processador.process({
        name: TAREFA_CONSULTAR_TENTATIVA,
        id: '1',
        data: { tentativaId: ID, sequencia: 1 },
      }),
    ).toBe('AGUARDANDO_CODIGO');
    expect(
      await processador.process({
        name: TAREFA_CONCLUIR_TENTATIVA,
        id: '2',
        data: { tentativaId: ID },
      }),
    ).toBe('SEM_CODIGO');
    expect(
      await processador.process({
        name: TAREFA_CANCELAR_TENTATIVA,
        id: '3',
        data: { tentativaId: ID, motivo: 'CLIENTE' },
      }),
    ).toBe('CANCELADA');
    expect(await processador.process({ name: 'outra', id: '4', data: {} })).toBe('IGNORADA');
    await expect(
      processador.process({
        name: TAREFA_CONSULTAR_TENTATIVA,
        id: '5',
        data: { tentativaId: 'x' },
      }),
    ).rejects.toThrow();
  });

  it('ofertas, saldo e manutenção', async () => {
    expect(await new OfertasProvedoresProcessador(amb.atualizarOfertas).process()).toEqual({
      atualizados: ['SMS24H'],
      falhas: [],
    });
    const saldo = new SaldoProvedoresProcessador(amb.atualizarSaldos);
    expect(await saldo.process({ name: TAREFA_ATUALIZAR_SALDOS, id: '1', data: undefined })).toBe(
      1,
    );
    expect(
      await saldo.process({ name: TAREFA_ATUALIZAR_SALDOS, id: '2', data: { codigo: 'SMS24H' } }),
    ).toBe(1);
    expect(await saldo.process({ name: TAREFA_ATUALIZAR_SALDOS, id: '3', data: 'lixo' })).toBe(1);

    const manutencao = new ManutencaoProvedoresProcessador(amb.varrer, amb.limpar, logger());
    expect(await manutencao.process({ name: TAREFA_VARRER_TENTATIVAS, id: '1', data: {} })).toEqual(
      { incertas: 0, consultasReagendadas: 1, cancelamentosReagendados: 0, encerradasPorPrazo: 0 },
    );
    expect(await manutencao.process({ name: TAREFA_LIMPAR_CODIGOS, id: '2', data: {} })).toEqual({
      apagadas: 2,
    });
    expect(await manutencao.process({ name: 'outra', id: '3', data: {} })).toEqual({});
  });
});
