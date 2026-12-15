import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { getQueueToken } from '@nestjs/bullmq';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Redis } from 'ioredis';
import { NotificadorMemoria, RelogioFalso } from '../../../test/falsos/provedores.falsos';
import { type RespostaFalsa, ServidorHttpFalso } from '../../../test/falsos/servidor-http-falso';
import { http } from '../../../test/integracao/http';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { pararWorker } from '../../../test/integracao/parar-worker';
import { AppModulo } from '../../app.modulo';
import { RELOGIO } from '../../compartilhado/aplicacao/relogio.porta';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../../compartilhado/infraestrutura/redis/redis.modulo';
import { configurarAplicacao } from '../../configurar-aplicacao';
import { AtivarProvedorCasoDeUso } from './aplicacao/casos-de-uso/ativar-provedor.caso-de-uso';
import { AtualizarOfertasCasoDeUso } from './aplicacao/casos-de-uso/atualizar-ofertas.caso-de-uso';
import { AtualizarSaldosCasoDeUso } from './aplicacao/casos-de-uso/atualizar-saldos.caso-de-uso';
import { CancelarTentativaCasoDeUso } from './aplicacao/casos-de-uso/cancelar-tentativa.caso-de-uso';
import { ConcluirTentativaCasoDeUso } from './aplicacao/casos-de-uso/concluir-tentativa.caso-de-uso';
import { ConfigurarProvedorCasoDeUso } from './aplicacao/casos-de-uso/configurar-provedor.caso-de-uso';
import { ConsultarCotacaoVigenteCasoDeUso } from './aplicacao/casos-de-uso/consultar-cotacao-vigente.caso-de-uso';
import { ConsultarCustosPorPedidosCasoDeUso } from './aplicacao/casos-de-uso/consultar-custos-por-pedidos.caso-de-uso';
import { ConsultarDisponibilidadeNiveisCasoDeUso } from './aplicacao/casos-de-uso/consultar-disponibilidade-niveis.caso-de-uso';
import { ConsultarEstadoTentativaCasoDeUso } from './aplicacao/casos-de-uso/consultar-estado-tentativa.caso-de-uso';
import { ConsultarTentativaCasoDeUso } from './aplicacao/casos-de-uso/consultar-tentativa.caso-de-uso';
import { DesativarProvedorCasoDeUso } from './aplicacao/casos-de-uso/desativar-provedor.caso-de-uso';
import { GerarTokenWebhookOnlineSimCasoDeUso } from './aplicacao/casos-de-uso/gerar-token-webhook-onlinesim.caso-de-uso';
import { LimparCodigosAntigosCasoDeUso } from './aplicacao/casos-de-uso/limpar-codigos-antigos.caso-de-uso';
import { ListarProvedoresCasoDeUso } from './aplicacao/casos-de-uso/listar-provedores.caso-de-uso';
import { ListarTentativasDoPedidoCasoDeUso } from './aplicacao/casos-de-uso/listar-tentativas-do-pedido.caso-de-uso';
import { ListarTentativasCasoDeUso } from './aplicacao/casos-de-uso/listar-tentativas.caso-de-uso';
import { PedirNovoSmsCasoDeUso } from './aplicacao/casos-de-uso/pedir-novo-sms.caso-de-uso';
import { RegistrarCotacaoDolarCasoDeUso } from './aplicacao/casos-de-uso/registrar-cotacao-dolar.caso-de-uso';
import {
  type NumeroSolicitado,
  SolicitarNumeroCasoDeUso,
  type SolicitarNumeroEntrada,
} from './aplicacao/casos-de-uso/solicitar-numero.caso-de-uso';
import { ResumirProvedoresPeriodoCasoDeUso } from './aplicacao/casos-de-uso/resumir-provedores-periodo.caso-de-uso';
import { ResumirTentativasPorPedidosCasoDeUso } from './aplicacao/casos-de-uso/resumir-tentativas-por-pedidos.caso-de-uso';
import { VarrerTentativasCasoDeUso } from './aplicacao/casos-de-uso/varrer-tentativas.caso-de-uso';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from './aplicacao/portas/agendador-tentativas.porta';
import { NOTIFICADOR_PLATAFORMA } from './aplicacao/portas/notificador-plataforma.porta';
import type { CodigoProvedor } from './dominio/codigo-provedor';
import { CodigoRecebidoEvento, TentativaEncerradaEvento } from './dominio/provedores.eventos';
import {
  OPCOES_ADAPTADORES,
  type OpcoesAdaptadores,
} from './infraestrutura/configuracao/registro-provedores';
import { FILA_PROVEDORES_CONSULTA } from './infraestrutura/filas/filas-provedores';
import {
  AgendadorRotinasProvedores,
  ConsultaProvedoresProcessador,
  ManutencaoProvedoresProcessador,
  OfertasProvedoresProcessador,
  SaldoProvedoresProcessador,
} from './infraestrutura/filas/provedores.processadores';
import { ProvedoresSemeador } from './infraestrutura/provedores.semeador';

const SEGREDO_CHIPSMS = 'segredo-webhook-chipsms';
const CREDENCIAIS: Record<Exclude<CodigoProvedor, 'SIMULADO'>, string> = {
  SMS24H: 'chave-sms24h-teste',
  SVN: 'chave-svn-teste',
  CHIPSMS: 'token-chipsms-teste',
  ONLINESIM: 'chave-onlinesim-teste',
};
const OPCOES_ADAPTADORES_TESTE: OpcoesAdaptadores = {
  tempos: { timeoutMs: 2000, compraTimeoutMs: 300 },
  simulado: { atrasoCodigoSegundos: 8, comportamento: 'ENTREGA', custoCentavos: 300n },
};

type Respostas = Record<string, RespostaFalsa | string | object>;

function ehRespostaFalsa(valor: RespostaFalsa | string | object): valor is RespostaFalsa {
  return typeof valor === 'object' && 'corpo' in valor;
}

/** Servidor falso de um fornecedor que responde pela chave calculada da requisição. */
class Fornecedor {
  readonly servidor = new ServidorHttpFalso();
  respostas: Respostas = {};
  url = '';

  constructor(
    chave: (req: { metodo: string; caminho: string; consulta: URLSearchParams }) => string,
  ) {
    this.servidor.rota = (req): RespostaFalsa => {
      const resposta = this.respostas[chave(req)];
      if (resposta === undefined) return { status: 404, corpo: 'sem rota' };
      return ehRespostaFalsa(resposta) ? resposta : { corpo: resposta };
    };
  }

  get recebidas(): ServidorHttpFalso['recebidas'] {
    return this.servidor.recebidas;
  }

  acoes(): string[] {
    return this.recebidas.map(
      (req) => req.consulta.get('action') ?? `${req.metodo} ${req.caminho}`,
    );
  }
}

describe('módulo provedores (integração com PostgreSQL, Redis e fornecedores falsos)', () => {
  const relogio = new RelogioFalso(new Date());
  const notificador = new NotificadorMemoria();
  const sms24h = new Fornecedor((req) => req.consulta.get('action') ?? '');
  const svn = new Fornecedor((req) => req.consulta.get('action') ?? '');
  const chipsms = new Fornecedor((req) => `${req.metodo} ${req.caminho.replace('/api/ext', '')}`);
  const onlinesim = new Fornecedor((req) => req.caminho.replace('/api/', '').replace('.php', ''));
  const eventos: (CodigoRecebidoEvento | TentativaEncerradaEvento)[] = [];
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;
  let fila: Queue;

  const caso = <T>(tipo: new (...args: never[]) => T): T => app.get(tipo);

  beforeAll(async () => {
    sms24h.url = `${await sms24h.servidor.iniciar()}/stubs/handler_api`;
    svn.url = `${await svn.servidor.iniciar()}/stubs/handler_api`;
    chipsms.url = `${await chipsms.servidor.iniciar()}/api/ext`;
    onlinesim.url = `${await onlinesim.servidor.iniciar()}/api`;

    const modulo = await Test.createTestingModule({ imports: [AppModulo] })
      .overrideProvider(RELOGIO)
      .useValue(relogio)
      .overrideProvider(NOTIFICADOR_PLATAFORMA)
      .useValue(notificador)
      .overrideProvider(OPCOES_ADAPTADORES)
      .useValue(OPCOES_ADAPTADORES_TESTE)
      // As rotinas periódicas são chamadas pelo teste, não pelo Job Scheduler.
      .overrideProvider(AgendadorRotinasProvedores)
      .useValue({})
      .compile();
    app = modulo.createNestApplication<NestExpressApplication>({ bufferLogs: true, rawBody: true });
    configurarAplicacao(app);
    await app.init();
    // Workers parados: os jobs ficam na fila para o teste conferir e executar à mão.
    for (const processador of [
      ConsultaProvedoresProcessador,
      OfertasProvedoresProcessador,
      SaldoProvedoresProcessador,
      ManutencaoProvedoresProcessador,
    ]) {
      await pararWorker(app.get(processador));
    }
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
    fila = app.get<Queue>(getQueueToken(FILA_PROVEDORES_CONSULTA));
    const emissor = app.get(EventEmitter2);
    emissor.on(CodigoRecebidoEvento.NOME, (evento: CodigoRecebidoEvento) => {
      eventos.push(evento);
    });
    emissor.on(TentativaEncerradaEvento.NOME, (evento: TentativaEncerradaEvento) => {
      eventos.push(evento);
    });
  });

  afterAll(async () => {
    await app.close();
    for (const fornecedor of [sms24h, svn, chipsms, onlinesim]) await fornecedor.servidor.parar();
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await fila.obliterate({ force: true });
    const chaves = [
      ...(await redis.keys('provedores:*')),
      ...(await redis.keys('limite:provedores:*')),
      ...(await redis.keys('simulado:*')),
    ];
    if (chaves.length > 0) await redis.del(...chaves);
    relogio.atual = new Date();
    eventos.length = 0;
    notificador.avisos.length = 0;
    for (const fornecedor of [sms24h, svn, chipsms, onlinesim]) {
      fornecedor.respostas = {};
      fornecedor.recebidas.length = 0;
    }
  });

  async function ativar(
    codigo: CodigoProvedor,
    configuracao: Record<string, unknown> = {},
  ): Promise<void> {
    const urls: Record<CodigoProvedor, string> = {
      SMS24H: sms24h.url,
      SVN: svn.url,
      CHIPSMS: chipsms.url,
      ONLINESIM: onlinesim.url,
      SIMULADO: '',
    };
    await caso(ConfigurarProvedorCasoDeUso).executar({
      codigo,
      ...(codigo === 'SIMULADO'
        ? { configuracao }
        : {
            credencial: CREDENCIAIS[codigo],
            configuracao: { urlBase: urls[codigo], ...configuracao },
          }),
      ...(codigo === 'CHIPSMS' ? { segredoWebhook: SEGREDO_CHIPSMS } : {}),
      ator: {},
    });
    await caso(AtivarProvedorCasoDeUso).executar({ codigo, ator: {} });
  }

  const pedido = (mudancas: Partial<SolicitarNumeroEntrada> = {}): SolicitarNumeroEntrada => ({
    pedidoId: randomUUID(),
    organizacaoId: randomUUID(),
    nivel: 'BRONZE',
    ordemTentativa: 1,
    precoVendaCentavos: 1000n,
    prazoOrcamentoEm: new Date(relogio.agora().getTime() + 10_000),
    ...mudancas,
  });

  /**
   * Desde a 006, `tentativas.pedido_id` aponta para `pedidos`: grava o pedido (e a organização
   * com o usuário que o criou) antes de pedir o número ao provedor.
   */
  async function solicitar(entrada: SolicitarNumeroEntrada): Promise<NumeroSolicitado> {
    await garantirPedido(entrada);
    return caso(SolicitarNumeroCasoDeUso).executar(entrada);
  }

  async function garantirPedido(entrada: SolicitarNumeroEntrada): Promise<void> {
    if ((await prisma.pedido.findUnique({ where: { id: entrada.pedidoId } })) !== null) return;
    const agora = new Date();
    const organizacao = await prisma.organizacao.findUnique({
      where: { id: entrada.organizacaoId },
    });
    const usuarioId = organizacao?.criadaPorUsuarioId ?? randomUUID();
    if (organizacao === null) {
      await prisma.usuario.create({
        data: {
          id: usuarioId,
          nome: 'Admin Teste',
          email: `admin-${usuarioId}@exemplo.com.br`,
          status: 'ATIVO',
          emailConfirmadoEm: agora,
          criadoEm: agora,
          atualizadoEm: agora,
        },
      });
      await prisma.organizacao.create({
        data: {
          id: entrada.organizacaoId,
          nome: 'Organização Teste',
          documentoTipo: 'CNPJ',
          documentoNumero: '11444777000161',
          emailContato: 'contato@exemplo.com.br',
          status: 'ATIVA',
          criadaPorUsuarioId: usuarioId,
          criadoEm: agora,
          atualizadoEm: agora,
        },
      });
    }
    await prisma.pedido.create({
      data: {
        id: entrada.pedidoId,
        organizacaoId: entrada.organizacaoId,
        usuarioId,
        nivel: entrada.nivel,
        status: 'CRIADO',
        precoCentavos: entrada.precoVendaCentavos,
        tentativasMaximas: 3,
        janelaExpiraEm: new Date(agora.getTime() + 1_200_000),
        aceiteVendaConcluidaEm: agora,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
  }

  async function jobs(): Promise<string[]> {
    const lista = await fila.getJobs(['waiting', 'delayed', 'active', 'completed'], 0, -1);
    return lista.flatMap((job) => (job.id === undefined ? [] : [job.id])).sort();
  }

  async function comprarSms24h(
    entrada: Partial<SolicitarNumeroEntrada> = {},
  ): Promise<NumeroSolicitado> {
    sms24h.respostas['getPrices'] = { '73': { wa: { '2.00': 5 } } };
    sms24h.respostas['getNumber'] =
      `ACCESS_NUMBER:${String(Date.now())}${String(Math.random()).slice(2, 6)}:5511987654321`;
    await caso(AtualizarOfertasCasoDeUso).executar();
    return solicitar(pedido(entrada));
  }

  async function linhaTentativa(id: string) {
    return prisma.tentativa.findUniqueOrThrow({ where: { id } });
  }

  it('RF03, RF25, RF26, RF27: configura com credencial cifrada, valida e lista os cinco', async () => {
    await caso(ConfigurarProvedorCasoDeUso).executar({
      codigo: 'SVN',
      credencial: CREDENCIAIS.SVN,
      configuracao: { urlBase: svn.url },
      ator: { usuarioId: randomUUID() },
    });
    const linha = await prisma.provedor.findUniqueOrThrow({ where: { codigo: 'SVN' } });
    expect(linha.credencialCifrada?.startsWith('v1.')).toBe(true);
    expect(linha.ativo).toBe(false);

    await expect(
      caso(ConfigurarProvedorCasoDeUso).executar({
        codigo: 'SVN',
        credencial: 'nova-chave-secreta',
        configuracao: { lang: 'ru' },
        ator: {},
      }),
    ).rejects.toMatchObject({ codigo: 'PROVEDORES_CONFIGURACAO_INVALIDA' });
    const auditoria = await prisma.auditoria.findMany({ where: { recursoTipo: 'provedor' } });
    expect(auditoria.map((entrada) => entrada.acao)).toEqual(['provedores.configurado']);
    expect(JSON.stringify(auditoria)).not.toContain(CREDENCIAIS.SVN);

    await expect(
      caso(AtivarProvedorCasoDeUso).executar({ codigo: 'CHIPSMS', ator: {} }),
    ).rejects.toMatchObject({ codigo: 'PROVEDORES_CREDENCIAL_AUSENTE' });
    await expect(
      caso(AtivarProvedorCasoDeUso).executar({ codigo: 'ONLINESIM', ator: {} }),
    ).rejects.toMatchObject({ codigo: 'PROVEDORES_CREDENCIAL_AUSENTE' });

    const lista = await caso(ListarProvedoresCasoDeUso).executar();
    expect(lista.map((item) => item.codigo)).toEqual([
      'SMS24H',
      'SVN',
      'CHIPSMS',
      'ONLINESIM',
      'SIMULADO',
    ]);
    expect(lista.find((item) => item.codigo === 'SVN')).toMatchObject({
      configurado: true,
      credencialConfigurada: true,
      ativo: false,
    });
    expect(lista.find((item) => item.codigo === 'SMS24H')?.configurado).toBe(false);
    expect(JSON.stringify(lista, (_, valor: unknown) => valor)).not.toContain(CREDENCIAIS.SVN);
    expect(JSON.stringify(lista)).not.toContain('v1.');
  });

  it('RF05, RF07: oferta em dólar convertida pela cotação vigente, com TTL curto', async () => {
    const cotacoes = caso(ConsultarCotacaoVigenteCasoDeUso);
    expect((await cotacoes.executar()).cotacao.origem).toBe('AMBIENTE');
    const oitoDias = new Date(relogio.agora().getTime() - 8 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    await caso(RegistrarCotacaoDolarCasoDeUso).executar({
      valor: '5.1',
      informadaEm: oitoDias,
      ator: {},
    });
    expect(await cotacoes.executar()).toMatchObject({ desatualizada: true });
    await caso(RegistrarCotacaoDolarCasoDeUso).executar({
      valor: '5.432100',
      informadaEm: relogio.agora().toISOString().slice(0, 10),
      ator: {},
    });
    const vigente = await cotacoes.executar();
    expect(vigente.cotacao.formatar()).toBe('5.432100');
    expect(vigente.desatualizada).toBe(false);
    for (const valor of ['0.5', '5,43']) {
      await expect(
        caso(RegistrarCotacaoDolarCasoDeUso).executar({
          valor,
          informadaEm: '2026-12-01',
          ator: {},
        }),
      ).rejects.toMatchObject({ codigo: 'PROVEDORES_COTACAO_INVALIDA' });
    }

    await ativar('SVN');
    svn.respostas['getPrices'] = { '73': { wa: { cost: 1.65, count: 12 } } };
    svn.respostas['getServicesAndCostWithStatistics'] = [{ id: 'wa', deliverability: 81 }];
    expect(await caso(AtualizarOfertasCasoDeUso).executar()).toEqual({
      atualizados: ['SVN'],
      falhas: [],
    });
    const guardada = await redis.get('provedores:ofertas:SVN');
    expect(guardada).toContain('"custoBrlCentavos":"897"');
    const ttl = await redis.ttl('provedores:ofertas:SVN');
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60);
    const resumo = (await caso(ListarProvedoresCasoDeUso).executar()).find(
      (item) => item.codigo === 'SVN',
    );
    expect(resumo?.oferta).toMatchObject({
      custoCentavos: 165,
      moeda: 'USD',
      custoBrlCentavos: 897,
      cotacao: '5.432100',
    });
    expect(resumo?.taxaEntrega).toMatchObject({ percentual: 81, origem: 'DECLARADA' });
    expect(svn.recebidas.every((req) => req.consulta.get('lang') === 'en')).toBe(true);
  });

  it('RF06, RF12, RF13, RF26: compra só pelo cache, troca de candidato e grava a tentativa', async () => {
    await ativar('SMS24H');
    await ativar('SVN');
    sms24h.respostas['getPrices'] = { '73': { wa: { '2.00': 5 } } };
    svn.respostas['getPrices'] = { '73': { wa: { cost: '0.50', count: 3 } } };
    svn.respostas['getServicesAndCostWithStatistics'] = [];
    await caso(AtualizarOfertasCasoDeUso).executar();
    expect(
      await caso(ConsultarDisponibilidadeNiveisCasoDeUso).executar({
        precosVendaCentavos: { BRONZE: 250n, SILVER: 100n, GOLD: 1000n },
      }),
    ).toEqual({ BRONZE: true, SILVER: false, GOLD: true });
    sms24h.recebidas.length = 0;
    svn.recebidas.length = 0;

    sms24h.respostas['getNumber'] = 'NO_NUMBERS';
    svn.respostas['getNumberV2'] = {
      activationId: 4242,
      phoneNumber: '5511912345678',
      activationCost: '0.50',
      activationOperator: 'vivo',
    };
    const entrada = pedido({ ordemTentativa: 3 });
    const numero = await solicitar(entrada);
    expect(numero.numeroTelefone).toBe('+5511912345678');
    expect(JSON.stringify(numero)).not.toMatch(/SVN|SMS24H|4242/);
    expect([...sms24h.acoes(), ...svn.acoes()]).toEqual(['getNumber', 'getNumberV2']);
    expect(svn.recebidas[0]?.consulta.get('maxPrice')).toBe('1.84');

    const linhas = await prisma.tentativa.findMany({
      where: { pedidoId: entrada.pedidoId },
      orderBy: { criadoEm: 'asc' },
      include: { provedor: true },
    });
    expect(linhas.map((linha) => [linha.provedor.codigo, linha.status, linha.ordem])).toEqual([
      ['SMS24H', 'FALHOU', 3],
      ['SVN', 'AGUARDANDO_CODIGO', 3],
    ]);
    const comNumero = linhas[1];
    expect(comNumero?.numeroTelefone).toBe('+5511912345678');
    expect(comNumero?.custoCentavos).toBe(50n);
    expect(comNumero?.custoBrlCentavos).toBe(272n);
    expect(comNumero?.cotacaoUsada?.toFixed(6)).toBe('5.430000');
    expect(
      (comNumero?.cancelavelApos?.getTime() ?? 0) - (comNumero?.numeroObtidoEm?.getTime() ?? 0),
    ).toBe(120_000);
    expect(await jobs()).toEqual([`consultar-${numero.tentativaId}-1`]);

    // Provedor já usado no pedido sai dos candidatos; todos recusando = nível indisponível.
    await expect(solicitar({ ...entrada, ordemTentativa: 4 })).rejects.toMatchObject({
      codigo: 'PROVEDORES_SEM_NUMERO_DISPONIVEL',
    });

    // Desativado sai da próxima compra.
    await caso(DesativarProvedorCasoDeUso).executar({ codigo: 'SVN', ator: {} });
    svn.recebidas.length = 0;
    await expect(solicitar(pedido())).rejects.toMatchObject({
      codigo: 'PROVEDORES_SEM_NUMERO_DISPONIVEL',
    });
    expect(svn.recebidas).toHaveLength(0);
  });

  it('RF10, RF14: Gold compra premium; tempo esgotado vira INCERTA com a mesma Idempotency-Key', async () => {
    await ativar('CHIPSMS');
    await ativar('SMS24H');
    chipsms.respostas['GET /servicos'] = {
      error: false,
      data: [{ code: 'wa', servidores: [{ prices: 1, premiumPrices: 4 }] }],
    };
    sms24h.respostas['getPrices'] = { '73': { wa: { '2.00': 5 } } };
    await caso(AtualizarOfertasCasoDeUso).executar();
    await redis.set(
      'provedores:taxa:CHIPSMS',
      JSON.stringify({ percentual: 95, amostra: 40, origem: 'MEDIDA' }),
      'EX',
      60,
    );

    chipsms.respostas['POST /compras'] = {
      corpo: { error: false, data: { compraId: 'c-1', numero: '5511911112222', valor: 4 } },
    };
    const gold = await solicitar(pedido({ nivel: 'GOLD' }));
    expect(JSON.parse(chipsms.recebidas.at(-1)?.corpo ?? '{}')).toMatchObject({
      chipPremium: true,
    });
    expect((await linhaTentativa(gold.tentativaId)).premium).toBe(true);

    chipsms.recebidas.length = 0;
    chipsms.respostas['POST /compras'] = {
      corpo: { error: false, data: { compraId: 'c-2', numero: '5511911113333' } },
      atrasoMs: 800,
    };
    sms24h.respostas['getNumber'] = 'ACCESS_NUMBER:777:5511987650000';
    const entrada = pedido();
    const numero = await solicitar(entrada);
    expect(numero.numeroTelefone).toBe('+5511987650000');
    const chaves = chipsms.recebidas.map((req) => req.cabecalhos['idempotency-key']);
    expect(chaves).toHaveLength(2);
    expect(chaves[0]).toBe(chaves[1]);
    const incerta = await prisma.tentativa.findFirstOrThrow({
      where: { pedidoId: entrada.pedidoId, status: 'INCERTA' },
    });
    expect(incerta.id).toBe(chaves[0]);
  });

  it('RF15, RF18, RF19: webhook da ChipSMS assinado leva à consulta e ao evento', async () => {
    await ativar('CHIPSMS');
    chipsms.respostas['GET /servicos'] = {
      error: false,
      data: [{ code: 'wa', servidores: [{ prices: '1.00' }] }],
    };
    chipsms.respostas['POST /compras'] = {
      error: false,
      data: { compraId: 'c-10', numero: '5511900001111' },
    };
    await caso(AtualizarOfertasCasoDeUso).executar();
    const numero = await solicitar(pedido());

    const corpo = JSON.stringify({ event: 'sms.received', data: { compraId: 'c-10' } });
    const enviar = (entrega: string, timestamp: number, segredo = SEGREDO_CHIPSMS) =>
      http(app)
        .post('/v1/webhooks/provedores/chipsms')
        .set('content-type', 'application/json')
        .set('x-chipsms-timestamp', String(timestamp))
        .set('x-chipsms-delivery', entrega)
        .set(
          'x-chipsms-signature',
          `sha256=${createHmac('sha256', segredo)
            .update(`${String(timestamp)}.${corpo}`)
            .digest('hex')}`,
        )
        .send(corpo);
    const agoraS = Math.floor(relogio.agora().getTime() / 1000);

    const resposta = await enviar('d-1', agoraS);
    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual({ recebido: true });
    expect(await jobs()).toContain(`consultar-${numero.tentativaId}-webhook-d-1`);
    expect((await enviar('d-1', agoraS)).status).toBe(200);
    expect((await jobs()).filter((id) => id.includes('webhook'))).toHaveLength(1);
    expect((await enviar('d-2', agoraS, 'outro')).status).toBe(401);
    expect((await enviar('d-3', agoraS - 301)).status).toBe(401);

    chipsms.respostas[`GET /compras/c-10`] = {
      error: false,
      data: { status: 'Código recebido', codigo: '123456' },
    };
    const consulta = caso(ConsultarEstadoTentativaCasoDeUso);
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: null })).toBe(
      'CODIGO_RECEBIDO',
    );
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: null })).toBe(
      'CODIGO_RECEBIDO',
    );
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ tentativaId: numero.tentativaId, primeiroCodigo: true });
    expect(
      (await caso(ConsultarTentativaCasoDeUso).executar({ tentativaId: numero.tentativaId }))
        .codigo,
    ).toBe('123456');

    // RF19: cancelada pelo fornecedor sem código.
    chipsms.respostas['POST /compras'] = {
      error: false,
      data: { compraId: 'c-11', numero: '5511900002222' },
    };
    const outro = await solicitar(pedido());
    chipsms.respostas['GET /compras/c-11'] = { error: false, data: { status: 'Cancelado' } };
    expect(await consulta.executar({ tentativaId: outro.tentativaId, sequencia: 1 })).toBe(
      'ENCERRADA_PELO_PROVEDOR',
    );
    expect(await linhaTentativa(outro.tentativaId)).toMatchObject({
      status: 'CANCELADA',
      motivoEncerramento: 'PROVEDOR',
    });
    expect(eventos.at(-1)).toBeInstanceOf(TentativaEncerradaEvento);
  });

  it('RF16, RF22, RF28: webhook da OnlineSim por token secreto e sem novo SMS', async () => {
    await ativar('ONLINESIM', { servico: 'whatsapp', pais: 55 });
    const primeiro = await caso(GerarTokenWebhookOnlineSimCasoDeUso).executar({ ator: {} });
    const { url } = await caso(GerarTokenWebhookOnlineSimCasoDeUso).executar({ ator: {} });
    const caminho = (endereco: string): string => new URL(endereco).pathname;
    const token = url.split('/').at(-1) ?? '';
    const linha = await prisma.provedor.findUniqueOrThrow({ where: { codigo: 'ONLINESIM' } });
    expect(linha.tokenWebhookHash).toMatch(/^[0-9a-f]{64}$/);
    expect(linha.tokenWebhookHash).not.toContain(token);

    onlinesim.respostas['getNumbersStats'] = {
      services: { service_whatsapp: { count: 3, price: 0.3 } },
    };
    onlinesim.respostas['getNum'] = { response: 1, tzid: 9001 };
    onlinesim.respostas['getState'] = [
      { tzid: 9001, response: 'TZ_NUM_WAIT', number: '+5511955554444', sum: 0.3 },
    ];
    await caso(AtualizarOfertasCasoDeUso).executar();
    const numero = await solicitar(pedido());
    expect(numero.suportaNovoSms).toBe(false);

    const aviso = { webhook_type: 'receiving_sms', operation_id: 9001 };
    expect((await http(app).post(caminho(primeiro.url)).send(aviso)).status).toBe(404);
    const resposta = await http(app).post(caminho(url)).send(aviso);
    expect(resposta.status).toBe(200);
    const webhook = (await jobs()).find((id) => id.includes('webhook'));
    expect(webhook).toBeDefined();
    expect(
      await caso(ConsultarEstadoTentativaCasoDeUso).executar({
        tentativaId: numero.tentativaId,
        sequencia: null,
      }),
    ).toBe('AGUARDANDO_CODIGO');
    expect((await linhaTentativa(numero.tentativaId)).codigo).toBeNull();
    expect(onlinesim.recebidas.at(-1)?.consulta.get('message_to_code')).toBe('1');

    await expect(
      caso(PedirNovoSmsCasoDeUso).executar({ tentativaId: numero.tentativaId }),
    ).rejects.toMatchObject({ codigo: 'PROVEDORES_NOVO_SMS_INDISPONIVEL' });
  });

  it('RF17, RF18, RF22: consulta encadeada, código atualizado e novo SMS com custo', async () => {
    await ativar('SVN');
    svn.respostas['getPrices'] = { '73': { wa: { cost: '0.50', count: 3 } } };
    svn.respostas['getServicesAndCostWithStatistics'] = [];
    svn.respostas['getNumberV2'] = { activationId: 31, phoneNumber: '5511912340000' };
    await caso(AtualizarOfertasCasoDeUso).executar();
    const numero = await solicitar(pedido());
    const consulta = caso(ConsultarEstadoTentativaCasoDeUso);

    svn.respostas['getStatus'] = 'STATUS_WAIT_CODE';
    relogio.avancarSegundos(5);
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: 1 })).toBe(
      'AGUARDANDO_CODIGO',
    );
    const delayed = await fila.getJobs(['delayed'], 0, -1);
    expect(delayed.find((job) => job.id === `consultar-${numero.tentativaId}-2`)?.delay).toBe(5000);

    svn.respostas['getStatus'] = 'STATUS_OK:123456';
    relogio.avancarSegundos(5);
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: 2 })).toBe(
      'CODIGO_RECEBIDO',
    );
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: null })).toBe(
      'CODIGO_RECEBIDO',
    );
    expect(eventos).toHaveLength(1);
    const primeiro = await linhaTentativa(numero.tentativaId);

    svn.respostas['setStatus'] = 'ACCESS_RETRY_GET';
    relogio.avancarSegundos(30);
    await caso(PedirNovoSmsCasoDeUso).executar({ tentativaId: numero.tentativaId });
    expect(svn.recebidas.at(-1)?.consulta.get('status')).toBe('3');
    expect((await linhaTentativa(numero.tentativaId)).custoAdicionalBrlCentavos).toBe(28n);

    svn.respostas['getStatus'] = 'STATUS_OK:654321';
    relogio.avancarSegundos(5);
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: 99 })).toBe(
      'CODIGO_RECEBIDO',
    );
    const atual = await linhaTentativa(numero.tentativaId);
    expect(atual.codigo).toBe('654321');
    expect(atual.codigoRecebidoEm).toEqual(primeiro.codigoRecebidoEm);
    expect(eventos.at(-1)).toMatchObject({ primeiroCodigo: false });

    relogio.avancarSegundos(1300);
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: 100 })).toBe(
      'NAO_PRECISA',
    );
  });

  it('RF20, RF21: cancelamento cedo fica pendente; conclusão chama setStatus 6 e repete no erro', async () => {
    await ativar('SMS24H');
    const numero = await comprarSms24h();
    sms24h.respostas['setStatus'] = 'CANNOT_BEFORE_2_MIN';
    relogio.avancarSegundos(30);
    expect(
      await caso(CancelarTentativaCasoDeUso).executar({
        tentativaId: numero.tentativaId,
        motivo: 'CLIENTE',
      }),
    ).toEqual({ resultado: 'CANCELAMENTO_PENDENTE' });
    expect((await linhaTentativa(numero.tentativaId)).status).toBe('CANCELAMENTO_PENDENTE');
    const cancelamento = (await fila.getJobs(['delayed'], 0, -1)).find((job) =>
      job.id?.startsWith(`cancelar-${numero.tentativaId}`),
    );
    expect(cancelamento?.delay).toBe(91_000);
    expect(
      await app
        .get<AgendadorTentativasPorta>(AGENDADOR_TENTATIVAS)
        .tentativasComJob('cancelamento'),
    ).toEqual(new Set([numero.tentativaId]));

    const comCodigo = await comprarSms24h();
    sms24h.respostas['getStatus'] = 'STATUS_OK:777888';
    await caso(ConsultarEstadoTentativaCasoDeUso).executar({
      tentativaId: comCodigo.tentativaId,
      sequencia: null,
    });
    sms24h.respostas['setStatus'] = { status: 500, corpo: '' };
    expect(
      await caso(ConcluirTentativaCasoDeUso).executar({ tentativaId: comCodigo.tentativaId }),
    ).toEqual({ resultado: 'CONCLUSAO_PENDENTE' });
    expect((await linhaTentativa(comCodigo.tentativaId)).status).toBe('CODIGO_RECEBIDO');
    expect((await jobs()).some((id) => id.startsWith(`concluir-${comCodigo.tentativaId}`))).toBe(
      true,
    );
    sms24h.respostas['setStatus'] = 'ACCESS_ACTIVATION';
    expect(
      await caso(ConcluirTentativaCasoDeUso).executar({ tentativaId: comCodigo.tentativaId }),
    ).toEqual({ resultado: 'CONCLUIDA' });
    expect(sms24h.recebidas.at(-1)?.consulta.get('status')).toBe('6');
  });

  it('RF20: ChipSMS dizendo que já há SMS grava o código lido', async () => {
    await ativar('CHIPSMS');
    chipsms.respostas['GET /servicos'] = {
      error: false,
      data: [{ code: 'wa', servidores: [{ prices: 1 }] }],
    };
    chipsms.respostas['POST /compras'] = {
      error: false,
      data: { compraId: 'c-20', numero: '5511900003333' },
    };
    await caso(AtualizarOfertasCasoDeUso).executar();
    const numero = await solicitar(pedido());
    chipsms.respostas['POST /compras/c-20/cancelar'] = {
      status: 400,
      corpo: { error: true, message: 'SMS já recebido para esta compra' },
    };
    chipsms.respostas['GET /compras/c-20'] = {
      error: false,
      data: { status: 'Código recebido', codigo: '246810' },
    };
    expect(
      await caso(CancelarTentativaCasoDeUso).executar({
        tentativaId: numero.tentativaId,
        motivo: 'CLIENTE',
      }),
    ).toEqual({ resultado: 'CODIGO_JA_RECEBIDO' });
    expect(await linhaTentativa(numero.tentativaId)).toMatchObject({
      status: 'CODIGO_RECEBIDO',
      codigo: '246810',
    });
  });

  it('RF23: falhas seguidas retiram por 15 min e sem saldo retira na hora com aviso', async () => {
    await ativar('SVN');
    svn.respostas['getBalance'] = { status: 500, corpo: '' };
    for (let i = 0; i < 5; i += 1) {
      await expect(
        caso(AtualizarSaldosCasoDeUso).executar({ codigo: 'SVN' }),
      ).rejects.toMatchObject({ codigo: 'PROVEDORES_INTEGRACAO_INDISPONIVEL' });
    }
    const retirado = await prisma.provedor.findUniqueOrThrow({ where: { codigo: 'SVN' } });
    expect(retirado.motivoRetirada).toBe('FALHAS');
    expect((retirado.retiradoAte?.getTime() ?? 0) - relogio.agora().getTime()).toBe(900_000);
    expect(notificador.avisos.map((aviso) => aviso.tipo)).toEqual(['provedores.retirado']);
    relogio.avancarSegundos(901);
    const svnResumo = (await caso(ListarProvedoresCasoDeUso).executar()).find(
      (item) => item.codigo === 'SVN',
    );
    expect(svnResumo?.retiradoAte).toBeNull();

    await ativar('SMS24H');
    sms24h.respostas['getPrices'] = { '73': { wa: { '2.00': 5 } } };
    await caso(AtualizarOfertasCasoDeUso).executar();
    sms24h.respostas['getNumber'] = 'NO_BALANCE';
    await expect(solicitar(pedido())).rejects.toMatchObject({
      codigo: 'PROVEDORES_SEM_NUMERO_DISPONIVEL',
    });
    expect(
      (await prisma.provedor.findUniqueOrThrow({ where: { codigo: 'SMS24H' } })).motivoRetirada,
    ).toBe('SEM_SALDO');
    expect(notificador.avisos.at(-1)?.mensagem).toContain('sem saldo');
  });

  it('RF24: alerta de saldo baixo uma vez por cruzamento', async () => {
    await ativar('SMS24H');
    const saldos = ['120.00', '98.00', '95.00', '150.00', '90.00'];
    for (const saldo of saldos) {
      sms24h.respostas['getBalance'] = `ACCESS_BALANCE:${saldo}`;
      await caso(AtualizarSaldosCasoDeUso).executar();
    }
    expect(
      notificador.avisos.filter((aviso) => aviso.tipo === 'provedores.saldo_baixo'),
    ).toHaveLength(2);
    expect(
      (await prisma.provedor.findUniqueOrThrow({ where: { codigo: 'SMS24H' } })).saldoBrlCentavos,
    ).toBe(9000n);
  });

  it('RF27, RF29, RF30: resumo de 7 dias, custos por pedido e limpeza de códigos', async () => {
    await ativar('SMS24H');
    // O mesmo fornecedor não repete no pedido, por isso dois pedidos.
    const pedidoId = randomUUID();
    const outroPedidoId = randomUUID();
    const semCodigo = await comprarSms24h({ pedidoId });
    const comCodigo = await comprarSms24h({ pedidoId: outroPedidoId, ordemTentativa: 2 });
    sms24h.respostas['getStatus'] = 'STATUS_CANCEL';
    await caso(ConsultarEstadoTentativaCasoDeUso).executar({
      tentativaId: semCodigo.tentativaId,
      sequencia: null,
    });
    sms24h.respostas['getStatus'] = 'STATUS_OK:135790';
    await caso(ConsultarEstadoTentativaCasoDeUso).executar({
      tentativaId: comCodigo.tentativaId,
      sequencia: null,
    });
    sms24h.respostas['setStatus'] = 'ACCESS_RETRY_GET';
    await caso(PedirNovoSmsCasoDeUso).executar({ tentativaId: comCodigo.tentativaId });

    const resumo = (await caso(ListarProvedoresCasoDeUso).executar()).find(
      (item) => item.codigo === 'SMS24H',
    );
    expect(resumo?.ultimos7Dias).toEqual({
      tentativas: 2,
      comCodigo: 1,
      custoSemCodigoBrlCentavos: 200,
    });
    expect(
      await caso(ConsultarCustosPorPedidosCasoDeUso).executar({
        pedidoIds: [pedidoId, outroPedidoId, randomUUID()],
      }),
    ).toMatchObject({ [pedidoId]: 0n, [outroPedidoId]: 200n });
    // Cancelada pelo cliente: não conta na taxa nem no custo do painel.
    const canceladoId = randomUUID();
    const cancelada = await comprarSms24h({ pedidoId: canceladoId });
    await prisma.tentativa.update({
      where: { id: cancelada.tentativaId },
      data: { status: 'CANCELADA', motivoEncerramento: 'CLIENTE', finalizadaEm: relogio.agora() },
    });
    const periodo = {
      inicio: new Date(relogio.agora().getTime() - 60_000),
      fim: new Date(relogio.agora().getTime() + 60_000),
    };
    const noPainel = (await caso(ResumirProvedoresPeriodoCasoDeUso).executar(periodo)).find(
      (item) => item.codigo === 'SMS24H',
    );
    expect(noPainel).toMatchObject({ tentativas: 2, sucessos: 1, taxaEntregaBps: 5000 });
    expect(noPainel?.custo.centavos).toBe(200n);
    const porPedido = await caso(ResumirTentativasPorPedidosCasoDeUso).executar({
      pedidoIds: [pedidoId, outroPedidoId, canceladoId],
    });
    expect(
      [pedidoId, outroPedidoId, canceladoId].map((id) => porPedido.get(id)?.custoBrlCentavos),
    ).toEqual([0n, 200n, 0n]);
    expect(
      (await caso(ListarTentativasDoPedidoCasoDeUso).executar({ pedidoId: outroPedidoId })).map(
        (item) => [item.ordem, item.status],
      ),
    ).toEqual([[2, 'CODIGO_RECEBIDO']]);
    const pagina = await caso(ListarTentativasCasoDeUso).executar({
      pagina: 1,
      tamanho: 10,
      provedor: 'SMS24H',
      status: 'CODIGO_RECEBIDO',
      de: new Date(relogio.agora().getTime() - 60_000),
      ate: new Date(relogio.agora().getTime() + 60_000),
    });
    expect(pagina.total).toBe(1);
    expect(JSON.stringify(pagina)).not.toContain('135790');

    // RF30: código de 31 dias apagado; de 29 dias, intacto.
    const antigo = await comprarSms24h();
    sms24h.respostas['getStatus'] = 'STATUS_OK:111222';
    await caso(ConsultarEstadoTentativaCasoDeUso).executar({
      tentativaId: antigo.tentativaId,
      sequencia: null,
    });
    const dia = 86_400_000;
    await prisma.tentativa.update({
      where: { id: antigo.tentativaId },
      data: { codigoRecebidoEm: new Date(relogio.agora().getTime() - 31 * dia) },
    });
    await prisma.tentativa.update({
      where: { id: comCodigo.tentativaId },
      data: { codigoRecebidoEm: new Date(relogio.agora().getTime() - 29 * dia) },
    });
    expect(await caso(LimparCodigosAntigosCasoDeUso).executar()).toEqual({ apagadas: 1 });
    expect(await linhaTentativa(antigo.tentativaId)).toMatchObject({
      codigo: null,
      textoSms: null,
      codigosApagadosEm: relogio.agora(),
    });
    expect((await linhaTentativa(comCodigo.tentativaId)).codigo).toBe('135790');
  });

  it('varredura e agendador: reagenda consulta perdida e marca compra presa como INCERTA', async () => {
    await ativar('SMS24H');
    const numero = await comprarSms24h();
    await fila.obliterate({ force: true });
    const agendador = app.get<AgendadorTentativasPorta>(AGENDADOR_TENTATIVAS);
    expect(await agendador.tentativasComJob('consulta')).toEqual(new Set());
    expect(await caso(VarrerTentativasCasoDeUso).executar()).toMatchObject({
      consultasReagendadas: 1,
    });
    expect(await agendador.tentativasComJob('consulta')).toEqual(new Set([numero.tentativaId]));
    expect(await caso(VarrerTentativasCasoDeUso).executar()).toMatchObject({
      consultasReagendadas: 0,
    });
    await agendador.agendarConclusao(numero.tentativaId, 1000);
    expect(await agendador.tentativasComJob('conclusao')).toEqual(new Set([numero.tentativaId]));
  });

  it('seed local: Simulado ativo, demais inativos e cotação do dia, idempotente', async () => {
    const semeador = new ProvedoresSemeador();
    await semeador.executar(app);
    await semeador.executar(app);
    const linhas = await prisma.provedor.findMany({ orderBy: { prioridade: 'asc' } });
    expect(linhas.map((linha) => [linha.codigo, linha.ativo, linha.credencialCifrada])).toEqual(
      expect.arrayContaining([
        ['SIMULADO', true, null],
        ['SMS24H', false, null],
        ['SVN', false, null],
        ['CHIPSMS', false, null],
        ['ONLINESIM', false, null],
      ]),
    );
    expect(linhas).toHaveLength(5);
    expect(await prisma.cotacaoDolar.count()).toBe(1);
  });

  it('RF04: Simulado entrega número na hora e o código depois do atraso (Redis)', async () => {
    await ativar('SIMULADO');
    await caso(AtualizarOfertasCasoDeUso).executar();
    const numero = await solicitar(pedido());
    expect(numero.numeroTelefone).toMatch(/^\+55119\d{8}$/);
    const consulta = caso(ConsultarEstadoTentativaCasoDeUso);
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: null })).toBe(
      'AGUARDANDO_CODIGO',
    );
    relogio.avancarSegundos(8);
    expect(await consulta.executar({ tentativaId: numero.tentativaId, sequencia: null })).toBe(
      'CODIGO_RECEBIDO',
    );
    expect((await linhaTentativa(numero.tentativaId)).codigo).toMatch(/^\d{6}$/);
  });
});
