import { describe, expect, it } from '@jest/globals';
import { UnrecoverableError, type JobsOptions } from 'bullmq';
import type { PinoLogger } from 'nestjs-pino';
import { kitIntegracoes } from '../../../../test/falsos/integracoes';
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import type { ConsultarSaldoCasoDeUso } from '../../carteira/aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import type { BuscarUsuariosPorIdsCasoDeUso } from '../../identidade/aplicacao/casos-de-uso/buscar-usuarios-por-ids.caso-de-uso';
import type {
  CriarNotificacaoCasoDeUso,
  EntradaCriarNotificacao,
} from '../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import type { ConsultarMembroCasoDeUso } from '../../organizacoes/aplicacao/casos-de-uso/consultar-membro.caso-de-uso';
import type { ConsultarSituacaoOrganizacaoCasoDeUso } from '../../organizacoes/aplicacao/casos-de-uso/consultar-situacao-organizacao.caso-de-uso';
import type { RegistrarEventoParaWebhooksCasoDeUso } from '../aplicacao/casos-de-uso/registrar-evento-para-webhooks.caso-de-uso';
import { AcessoOrganizacaoAdaptador } from './adaptadores/acesso-organizacao.adaptador';
import { CarteiraIntegracoesAdaptador } from './adaptadores/carteira-integracoes.adaptador';
import { NotificadorIntegracoesAdaptador } from './adaptadores/notificador-integracoes.adaptador';
import { UsuariosIntegracoesAdaptador } from './adaptadores/usuarios-integracoes.adaptador';
import { OuvintesWebhooks } from './eventos/ouvintes-webhooks';
import { AgendadorWebhooksBullmq, type FilaWebhooks } from './filas/agendador-webhooks.bullmq';
import {
  CRON_LIMPEZA_WEBHOOKS,
  FUSO_LIMPEZA_WEBHOOKS,
  TAREFA_ENTREGAR_WEBHOOK,
  TAREFA_LIMPAR_ENTREGAS,
} from './filas/filas-integracoes';
import {
  AgendadorRotinasWebhooks,
  type FilaComAgendador,
  WebhooksProcessador,
} from './filas/integracoes.processadores';

const ORGANIZACAO_ID = '0193a3f2-0000-7000-8000-0000000000aa';
const ADMIN_ID = '0193a3f2-0000-7000-8000-0000000000bb';
const ENTREGA_ID = '0193a3f2-0000-7000-8000-0000000000cc';

class FilaFalsa implements FilaWebhooks, FilaComAgendador {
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

/** Logger que guarda as chamadas (o conteúdo é conferido contra dados sensíveis). */
function loggerMemoria(): PinoLogger & { linhas: unknown[][] } {
  const linhas: unknown[][] = [];
  const guardar = (...args: unknown[]): void => {
    linhas.push(args);
  };
  return {
    linhas,
    setContext: () => undefined,
    info: guardar,
    warn: guardar,
    error: guardar,
    debug: guardar,
  } as unknown as PinoLogger & { linhas: unknown[][] };
}

describe('filas dos webhooks (Design técnico, Entrega)', () => {
  it('enfileira entrega e reenvio com jobId determinístico, 8 tentativas e backoff exponencial', async () => {
    const fila = new FilaFalsa();
    const { opcoes } = kitIntegracoes();
    const agendador = new AgendadorWebhooksBullmq(fila, opcoes);
    await agendador.entregar(ENTREGA_ID);
    await agendador.reenviar(ENTREGA_ID, 2);
    const comuns = {
      attempts: 8,
      backoff: { type: 'exponential', delay: 30_000 },
      removeOnComplete: true,
      removeOnFail: true,
    };
    expect(fila.jobs).toEqual([
      {
        nome: TAREFA_ENTREGAR_WEBHOOK,
        dados: { entregaId: ENTREGA_ID },
        opcoes: { jobId: `entregar-webhook-${ENTREGA_ID}`, ...comuns },
      },
      {
        nome: TAREFA_ENTREGAR_WEBHOOK,
        dados: { entregaId: ENTREGA_ID },
        opcoes: { jobId: `reenviar-webhook-${ENTREGA_ID}-2`, ...comuns },
      },
    ]);
    expect(fila.jobs.every((job) => !String(job.opcoes.jobId).includes(':'))).toBe(true);
  });

  it('registra a limpeza diária às 04:00 de São Paulo (RNF05)', async () => {
    const fila = new FilaFalsa();
    await new AgendadorRotinasWebhooks(fila).onApplicationBootstrap();
    expect(fila.agendadores).toEqual([
      {
        id: TAREFA_LIMPAR_ENTREGAS,
        repeticao: { pattern: CRON_LIMPEZA_WEBHOOKS, tz: FUSO_LIMPEZA_WEBHOOKS },
        modelo: { name: TAREFA_LIMPAR_ENTREGAS, opts: { attempts: 1 } },
      },
    ]);
    expect(CRON_LIMPEZA_WEBHOOKS).toBe('0 4 * * *');
  });

  it('o processador entrega com a tentativa do ciclo vinda do job e limpa as antigas', async () => {
    const k = kitIntegracoes();
    const logger = loggerMemoria();
    const processador = new WebhooksProcessador(
      k.casos.entregar,
      k.casos.limparEntregas,
      k.opcoes,
      logger,
    );
    const { visao } = await k.casos.criarWebhook.executar({
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: ADMIN_ID,
      url: 'https://receptor.exemplo.dev/hook',
      eventos: ['pedido.cancelado'],
    });
    const { entregaId } = await k.casos.testarWebhook.executar({
      organizacaoId: ORGANIZACAO_ID,
      webhookId: visao.id,
    });

    k.cliente.respostas.push({ statusHttp: 500, duracaoMs: 5, erro: 'resposta HTTP 500' });
    // Tentativa 8 de 8 sem sucesso: a entrega termina FALHOU (mesmo com attemptsMade além).
    expect(
      await processador.process({
        name: TAREFA_ENTREGAR_WEBHOOK,
        data: { entregaId },
        id: '1',
        attemptsMade: 9,
        opts: { attempts: 8 },
      }),
    ).toBe('FALHOU');
    expect(
      await processador.process({
        name: TAREFA_ENTREGAR_WEBHOOK,
        data: { entregaId },
        id: '2',
        attemptsMade: 0,
        opts: {},
      }),
    ).toBe('IGNORADA');

    k.relogio.avancar(31 * 86_400);
    expect(
      await processador.process({
        name: TAREFA_LIMPAR_ENTREGAS,
        data: {},
        id: '3',
        attemptsMade: 0,
        opts: {},
      }),
    ).toBe('APAGADAS:1');
    expect(
      await processador.process({
        name: TAREFA_LIMPAR_ENTREGAS,
        data: {},
        id: '4',
        attemptsMade: 0,
        opts: {},
      }),
    ).toBe('APAGADAS:0');
    expect(
      await processador.process({ name: 'outra', data: {}, id: '5', attemptsMade: 0, opts: {} }),
    ).toBe('IGNORADA');
  });

  it('dados inválidos no job não repetem; falha do job vai para o log sem dados', async () => {
    const k = kitIntegracoes();
    const logger = loggerMemoria();
    const processador = new WebhooksProcessador(
      k.casos.entregar,
      k.casos.limparEntregas,
      k.opcoes,
      logger,
    );
    await expect(
      processador.process({
        name: TAREFA_ENTREGAR_WEBHOOK,
        data: { entregaId: 'x' },
        id: '1',
        attemptsMade: 0,
        opts: { attempts: 8 },
      }),
    ).rejects.toBeInstanceOf(UnrecoverableError);
    processador.aoFalhar(
      {
        name: TAREFA_ENTREGAR_WEBHOOK,
        data: { entregaId: ENTREGA_ID },
        id: '1',
        attemptsMade: 2,
        opts: { attempts: 8 },
      },
      new Error('resposta HTTP 500'),
    );
    expect(logger.linhas.at(-1)).toEqual([
      { tarefa: TAREFA_ENTREGAR_WEBHOOK, jobId: '1', tentativa: 2, tentativas: 8, erro: 'Error' },
      'job de webhook falhou',
    ]);
  });
});

describe('ouvintes dos eventos (RF20)', () => {
  it('erro ao registrar entregas só vai para o log', async () => {
    const logger = loggerMemoria();
    const falha = new Error('banco fora');
    const registrar = {
      executar: () => Promise.reject(falha),
    } as unknown as RegistrarEventoParaWebhooksCasoDeUso;
    await new OuvintesWebhooks(registrar, logger).aoExpirar({
      pedidoId: 'p1',
      organizacaoId: ORGANIZACAO_ID,
      ocorridoEm: new Date(),
    });
    expect(logger.linhas).toEqual([
      [
        { err: falha, tipo: 'pedido.expirado', organizacaoId: ORGANIZACAO_ID },
        'falha ao registrar entregas de webhook',
      ],
    ]);
  });
});

describe('adaptadores da integração', () => {
  const naoEncontrada = new ErroDominio({
    codigo: 'ORGANIZACAO_NAO_ENCONTRADA',
    tipo: 'NAO_ENCONTRADO',
    mensagemUsuario: 'x',
  });

  it('acesso: organização ativa libera; bloqueada ou inexistente bloqueia; outro erro sobe', async () => {
    const acesso = (
      situacao: () => Promise<{ status: string }>,
      membro: { perfil: string; status: string } | null = null,
    ) =>
      new AcessoOrganizacaoAdaptador(
        { executar: situacao } as unknown as ConsultarSituacaoOrganizacaoCasoDeUso,
        { executar: () => Promise.resolve(membro) } as unknown as ConsultarMembroCasoDeUso,
      );
    expect(await acesso(() => Promise.resolve({ status: 'ATIVA' })).organizacaoBloqueada('o')).toBe(
      false,
    );
    expect(
      await acesso(() => Promise.resolve({ status: 'BLOQUEADA' })).organizacaoBloqueada('o'),
    ).toBe(true);
    expect(await acesso(() => Promise.reject(naoEncontrada)).organizacaoBloqueada('o')).toBe(true);
    const falha = new Error('banco fora');
    await expect(acesso(() => Promise.reject(falha)).organizacaoBloqueada('o')).rejects.toBe(falha);
  });

  it('acesso: só Admin ativo mantém a chave valendo (RF09)', async () => {
    const membro = (dados: { perfil: string; status: string } | null) =>
      new AcessoOrganizacaoAdaptador(
        {} as unknown as ConsultarSituacaoOrganizacaoCasoDeUso,
        { executar: () => Promise.resolve(dados) } as unknown as ConsultarMembroCasoDeUso,
      ).ehAdminAtivo('o', 'u');
    expect(await membro({ perfil: 'ADMIN', status: 'ATIVO' })).toBe(true);
    expect(await membro({ perfil: 'OPERADOR', status: 'ATIVO' })).toBe(false);
    expect(await membro({ perfil: 'ADMIN', status: 'REMOVIDO' })).toBe(false);
    expect(await membro(null)).toBe(false);
  });

  it('usuários: nome por id', async () => {
    const usuarios = new UsuariosIntegracoesAdaptador({
      executar: () => Promise.resolve([{ id: ADMIN_ID, nome: 'Ana Admin' }]),
    } as unknown as BuscarUsuariosPorIdsCasoDeUso);
    expect(await usuarios.nomes([ADMIN_ID])).toEqual(new Map([[ADMIN_ID, 'Ana Admin']]));
  });

  it('carteira: saldo em centavos como número', async () => {
    const carteira = new CarteiraIntegracoesAdaptador({
      executar: () =>
        Promise.resolve({
          saldoDisponivel: Dinheiro.deCentavos(5000n),
          saldoReservado: Dinheiro.deCentavos(1300n),
        }),
    } as unknown as ConsultarSaldoCasoDeUso);
    expect(await carteira.saldo(ORGANIZACAO_ID)).toEqual({
      saldoDisponivelCentavos: 5000,
      saldoReservadoCentavos: 1300,
    });
  });

  it('notificador: Admins (integracoes:gerenciar), só o host da URL e deduplicação por desativação', async () => {
    const enviadas: EntradaCriarNotificacao[] = [];
    const notificador = new NotificadorIntegracoesAdaptador({
      executar: (entrada: EntradaCriarNotificacao) => {
        enviadas.push(entrada);
        return Promise.resolve({ criadas: 1 });
      },
    } as unknown as CriarNotificacaoCasoDeUso);
    const desativadoEm = new Date('2026-12-07T12:00:00.000Z');
    await notificador.webhookDesativado({
      organizacaoId: ORGANIZACAO_ID,
      webhookId: 'w1',
      url: 'https://receptor.exemplo.dev/hook?token=segredo',
      falhasSeguidas: 10,
      desativadoEm,
    });
    expect(enviadas).toHaveLength(1);
    const [enviada] = enviadas;
    expect(enviada).toMatchObject({
      organizacaoId: ORGANIZACAO_ID,
      tipo: 'integracoes.webhook_desativado',
      link: '/integracoes/webhooks/w1',
      referencia: { tipo: 'webhook', id: 'w1' },
      destinatarios: { permissao: 'integracoes:gerenciar' },
      chaveDeduplicacao: `integracoes.webhook_desativado:w1:${desativadoEm.toISOString()}`,
    });
    expect(enviada?.mensagem).toContain('receptor.exemplo.dev');
    expect(enviada?.mensagem).toContain('10 entregas');
    expect(JSON.stringify(enviada)).not.toContain('token=segredo');
  });
});
