import { describe, expect, it } from '@jest/globals';
import type { JobsOptions } from 'bullmq';
import {
  loggerMemoria,
  montarLandings,
  ORGANIZACAO_ID,
  publicarLanding,
  USUARIO_ID,
} from '../../../../test/falsos/landings';
import { RelogioFalso } from '../../../../test/falsos/provedores.falsos';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import type { CobrarDiretoCasoDeUso } from '../../carteira/aplicacao/casos-de-uso/cobrar-direto.caso-de-uso';
import type {
  CriarNotificacaoCasoDeUso,
  EntradaCriarNotificacao,
} from '../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import type { ConsultarSituacaoOrganizacaoCasoDeUso } from '../../organizacoes/aplicacao/casos-de-uso/consultar-situacao-organizacao.caso-de-uso';
import { CarteiraLandingsAdaptador } from './adaptadores/carteira-landings.adaptador';
import {
  NotificadorLandingsAdaptador,
  TIPO_NOTIFICACAO_PERTO_DE_VENCER,
} from './adaptadores/notificador-landings.adaptador';
import { OrganizacaoSituacaoAdaptador } from './adaptadores/organizacao-situacao.adaptador';
import { AgendadorLandingsBullmq, type FilaLandings } from './filas/agendador-landings.redis';
import {
  TAREFA_AVISAR_VENCIMENTO,
  TAREFA_LIMPAR_LANDINGS,
  TAREFA_RETIRAR_LANDING,
  TAREFA_VARRER_LANDINGS,
} from './filas/filas-landings';
import {
  AgendadorRotinasLandings,
  type FilaComAgendador,
  LandingsProcessador,
} from './filas/landings.processadores';

const LANDING_ID = '0193a3f2-0000-7000-8000-00000000b001';

class FilaFalsa implements FilaLandings, FilaComAgendador {
  readonly jobs: { nome: string; dados: Record<string, unknown>; opcoes: JobsOptions }[] = [];
  readonly agendadores: { id: string; repeticao: unknown; modelo: unknown }[] = [];

  add(nome: string, dados: Record<string, unknown>, opcoes: JobsOptions): Promise<unknown> {
    this.jobs.push({ nome, dados, opcoes });
    return Promise.resolve(undefined);
  }

  upsertJobScheduler(id: string, repeticao: unknown, modelo: unknown): Promise<unknown> {
    this.agendadores.push({ id, repeticao, modelo });
    return Promise.resolve(undefined);
  }
}

describe('filas das landings', () => {
  it('agenda vencimento e aviso com jobId determinístico e atraso não negativo', async () => {
    const fila = new FilaFalsa();
    const relogio = new RelogioFalso(new Date('2026-12-07T12:00:00.000Z'));
    const agendador = new AgendadorLandingsBullmq(fila, relogio);
    const venceEm = new Date('2026-12-08T12:00:00.000Z');
    await agendador.agendarVencimento(LANDING_ID, venceEm);
    await agendador.agendarAviso(LANDING_ID, venceEm, new Date('2026-12-07T11:00:00.000Z'));
    expect(fila.jobs).toEqual([
      {
        nome: TAREFA_RETIRAR_LANDING,
        dados: { landingId: LANDING_ID, venceEmMs: venceEm.getTime() },
        opcoes: {
          jobId: `retirar-landing-${LANDING_ID}-${String(venceEm.getTime())}`,
          delay: 86_400_000,
          removeOnComplete: true,
        },
      },
      {
        nome: TAREFA_AVISAR_VENCIMENTO,
        dados: { landingId: LANDING_ID, venceEmMs: venceEm.getTime() },
        opcoes: {
          jobId: `avisar-landing-${LANDING_ID}-${String(venceEm.getTime())}`,
          delay: 0,
          removeOnComplete: true,
        },
      },
    ]);
    expect(fila.jobs.every((job) => !String(job.opcoes.jobId).includes(':'))).toBe(true);
  });

  it('registra a varredura periódica e a limpeza diária às 03:30 de São Paulo', async () => {
    const fila = new FilaFalsa();
    await new AgendadorRotinasLandings(fila, { varreduraMs: 60_000 }).onApplicationBootstrap();
    expect(fila.agendadores).toEqual([
      {
        id: TAREFA_VARRER_LANDINGS,
        repeticao: { every: 60_000 },
        modelo: { name: TAREFA_VARRER_LANDINGS, opts: { attempts: 1 } },
      },
      {
        id: TAREFA_LIMPAR_LANDINGS,
        repeticao: { pattern: '30 3 * * *', tz: 'America/Sao_Paulo' },
        modelo: { name: TAREFA_LIMPAR_LANDINGS, opts: { attempts: 1 } },
      },
    ]);
  });

  it('o processador chama o caso de uso de cada tarefa', async () => {
    const kit = montarLandings();
    const processador = new LandingsProcessador(
      kit.vencer,
      kit.avisar,
      kit.varrer,
      kit.apagarVencidas,
      loggerMemoria(),
    );
    const { landing } = await publicarLanding(kit, 24);
    const venceEmMs = new Date(landing.dados.venceEm ?? 0).getTime();
    const dados = { landingId: landing.dados.id, venceEmMs };

    kit.relogio.avancarSegundos(19 * 3600);
    expect(
      await processador.process({ name: TAREFA_AVISAR_VENCIMENTO, data: dados, id: '1' }),
    ).toEqual({ avisada: true });
    kit.relogio.avancarSegundos(5 * 3600);
    expect(
      await processador.process({ name: TAREFA_RETIRAR_LANDING, data: dados, id: '2' }),
    ).toEqual({ vencida: true });
    expect(await processador.process({ name: TAREFA_VARRER_LANDINGS, data: {}, id: '3' })).toEqual({
      vencidas: 0,
      avisadas: 0,
    });
    expect(await processador.process({ name: TAREFA_LIMPAR_LANDINGS, data: {}, id: '4' })).toEqual({
      apagadas: 0,
    });
    expect(await processador.process({ name: 'outra', data: {}, id: '5' })).toEqual({});
  });

  it('dados inválidos na tarefa falham (o BullMQ registra a falha)', async () => {
    const kit = montarLandings();
    const processador = new LandingsProcessador(
      kit.vencer,
      kit.avisar,
      kit.varrer,
      kit.apagarVencidas,
      loggerMemoria(),
    );
    await expect(
      processador.process({ name: TAREFA_RETIRAR_LANDING, data: { landingId: 'x' }, id: '1' }),
    ).rejects.toThrow();
  });
});

describe('adaptadores das landings', () => {
  it('carteira: cobrança direta com a referência da publicação (ADR-006)', async () => {
    const chamadas: unknown[] = [];
    const cobrarDireto = {
      executar: (entrada: unknown) => {
        chamadas.push(entrada);
        return Promise.resolve();
      },
    } as unknown as CobrarDiretoCasoDeUso;
    await new CarteiraLandingsAdaptador(cobrarDireto).cobrar({
      organizacaoId: ORGANIZACAO_ID,
      publicacaoId: 'pub-1',
      usuarioId: USUARIO_ID,
      valor: Dinheiro.deCentavos(1500n),
      descricao: 'Publicação da landing atlas por 24 h',
    });
    expect(chamadas).toEqual([
      {
        organizacaoId: ORGANIZACAO_ID,
        referencia: { tipo: 'LANDING_PUBLICACAO', id: 'pub-1' },
        autor: { tipo: 'USUARIO', id: USUARIO_ID },
        valor: Dinheiro.deCentavos(1500n),
        descricao: 'Publicação da landing atlas por 24 h',
      },
    ]);
  });

  it('situação: ativa serve; bloqueada ou inexistente não serve; outro erro sobe', async () => {
    const situacao = (resposta: () => Promise<{ status: string }>) =>
      new OrganizacaoSituacaoAdaptador({
        executar: resposta,
      } as unknown as ConsultarSituacaoOrganizacaoCasoDeUso);
    expect(await situacao(() => Promise.resolve({ status: 'ATIVA' })).estaBloqueada('o')).toBe(
      false,
    );
    expect(await situacao(() => Promise.resolve({ status: 'BLOQUEADA' })).estaBloqueada('o')).toBe(
      true,
    );
    const naoEncontrada = new ErroDominio({
      codigo: 'ORGANIZACAO_NAO_ENCONTRADA',
      tipo: 'NAO_ENCONTRADO',
      mensagemUsuario: 'x',
    });
    expect(await situacao(() => Promise.reject(naoEncontrada)).estaBloqueada('o')).toBe(true);
    const falha = new Error('banco fora');
    await expect(situacao(() => Promise.reject(falha)).estaBloqueada('o')).rejects.toBe(falha);
  });

  it('notificador: publicador e Admins com a mesma chave de deduplicação (RF20)', async () => {
    const enviadas: EntradaCriarNotificacao[] = [];
    const criar = {
      executar: (entrada: EntradaCriarNotificacao) => {
        enviadas.push(entrada);
        return Promise.resolve({ criadas: 1 });
      },
    } as unknown as CriarNotificacaoCasoDeUso;
    const notificador = new NotificadorLandingsAdaptador(criar);
    const venceEm = new Date('2026-12-08T15:00:00.000Z');
    await notificador.avisarPertoDeVencer({
      organizacaoId: ORGANIZACAO_ID,
      landingId: LANDING_ID,
      nome: 'Site Atlas',
      venceEm,
      publicadorId: USUARIO_ID,
    });
    expect(enviadas).toHaveLength(2);
    const [publicador, admins] = enviadas;
    expect(publicador?.destinatarios).toEqual({ usuarioIds: [USUARIO_ID] });
    expect(admins?.destinatarios).toEqual({ permissao: 'equipe:gerenciar' });
    expect(publicador?.chaveDeduplicacao).toBe(
      `${TIPO_NOTIFICACAO_PERTO_DE_VENCER}:landing:${LANDING_ID}:${String(venceEm.getTime())}`,
    );
    expect(admins?.chaveDeduplicacao).toBe(publicador?.chaveDeduplicacao);
    expect(publicador).toMatchObject({
      organizacaoId: ORGANIZACAO_ID,
      tipo: 'landing.perto_de_vencer',
      link: `/landings/${LANDING_ID}`,
      referencia: { tipo: 'landing', id: LANDING_ID },
    });
    expect(publicador?.mensagem).toContain('"Site Atlas"');
    expect(publicador?.mensagem).toContain('08/12, 12:00');
    expect(publicador?.titulo.length).toBeLessThanOrEqual(120);

    enviadas.length = 0;
    await notificador.avisarPertoDeVencer({
      organizacaoId: ORGANIZACAO_ID,
      landingId: LANDING_ID,
      nome: 'Site Atlas',
      venceEm,
      publicadorId: null,
    });
    expect(enviadas.map((entrada) => entrada.destinatarios)).toEqual([
      { permissao: 'equipe:gerenciar' },
    ]);
  });
});
