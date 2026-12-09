import { createHmac, randomUUID } from 'node:crypto';
import { setTimeout as esperarMs } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Redis } from 'ioredis';
import { NumerosFalsos } from '../../../test/falsos/pedidos';
import { ServidorHttpFalso } from '../../../test/falsos/servidor-http-falso';
import { capturarLogs } from '../../../test/integracao/capturar-logs';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import { http } from '../../../test/integracao/http';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { pararWorker } from '../../../test/integracao/parar-worker';
import { Dinheiro } from '../../compartilhado/dominio/dinheiro';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../../compartilhado/infraestrutura/redis/redis.modulo';
import { AjustarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { DefinirPrecoNivelCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/definir-preco-nivel.caso-de-uso';
import { RegistrarCodigoPedidoCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/registrar-codigo-pedido.caso-de-uso';
import { NUMEROS_PORTA } from '../pedidos/aplicacao/portas/numeros.porta';
import {
  AgendadorRotinasPedidos,
  CicloPedidosProcessador,
  ManutencaoPedidosProcessador,
} from '../pedidos/infraestrutura/filas/pedidos.processadores';
import { CriarChaveApiCasoDeUso } from './aplicacao/casos-de-uso/criar-chave-api.caso-de-uso';
import { CriarWebhookCasoDeUso } from './aplicacao/casos-de-uso/criar-webhook.caso-de-uso';
import {
  EntregarWebhookCasoDeUso,
  TentativaWebhookSemSucesso,
} from './aplicacao/casos-de-uso/entregar-webhook.caso-de-uso';
import { ReenviarEntregaWebhookCasoDeUso } from './aplicacao/casos-de-uso/reenviar-entrega-webhook.caso-de-uso';
import { RevogarChaveApiCasoDeUso } from './aplicacao/casos-de-uso/revogar-chave-api.caso-de-uso';
import { RotacionarSegredoWebhookCasoDeUso } from './aplicacao/casos-de-uso/rotacionar-segredo-webhook.caso-de-uso';
import { TestarWebhookCasoDeUso } from './aplicacao/casos-de-uso/testar-webhook.caso-de-uso';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from './aplicacao/opcoes-integracoes';
import type { EscopoChaveApi } from './dominio/escopo-chave-api';
import type { TipoEventoWebhook } from './dominio/tipo-evento-webhook';
import {
  AgendadorRotinasWebhooks,
  WebhooksProcessador,
} from './infraestrutura/filas/integracoes.processadores';
import {
  ClienteHttpWebhookNode,
  ERRO_DESTINO_NAO_PERMITIDO,
} from './infraestrutura/http/cliente-http-webhook.node';
import { ValidadorDestinoBlockList } from './infraestrutura/seguranca/validador-destino.blocklist';

/**
 * API pública e webhooks de saída ponta a ponta contra PostgreSQL e Redis reais (spec 009).
 * Fornecedores de número FALSOS em memória (nunca chama provedor); o receptor dos webhooks é
 * um servidor `node:http` local. Os jobs de entrega são executados pelo teste (worker pausado)
 * para controlar cada tentativa. Escrito sem Docker disponível: roda com
 * `pnpm test:integration`.
 */

/** Opções da integração no teste: receptor em 127.0.0.1 (só fora de produção) e http. */
const OPCOES_TESTE: OpcoesIntegracoes = {
  chavesMaximoPorOrganizacao: 20,
  falhasAutenticacaoPorMinuto: 30,
  webhooksMaximoPorOrganizacao: 10,
  webhooksTempoLimiteMs: 2_000,
  webhooksTentativas: 8,
  webhooksAtrasoInicialMs: 10,
  webhooksFalhasParaDesativar: 10,
  webhooksRetencaoDias: 30,
  webhooksConcorrencia: 2,
  exigirHttps: false,
  redePrivadaPermitida: true,
};

/** IP do cliente simulado atrás do proxy confiável (X-Forwarded-For). */
const IP_CLIENTE = '198.51.100.7';

async function esperar(condicao: () => Promise<boolean>, tentativas = 60): Promise<void> {
  for (let i = 0; i < tentativas; i += 1) {
    if (await condicao()) return;
    await esperarMs(50);
  }
  throw new Error('condição não atingida a tempo');
}

describe('API pública e webhooks (integração com PostgreSQL e Redis)', () => {
  const numeros = new NumerosFalsos({ agora: () => new Date(Date.now() - 300_000) });
  const logs = capturarLogs();
  const receptor = new ServidorHttpFalso();
  let urlReceptor: string;
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;
  let organizacaoId: string;
  let usuarioId: string;

  beforeAll(async () => {
    urlReceptor = `${await receptor.iniciar()}/webhook`;
    app = await criarAplicacao(
      [],
      [
        { provide: NUMEROS_PORTA, useValue: numeros },
        { provide: OPCOES_INTEGRACOES, useValue: OPCOES_TESTE },
        { provide: AgendadorRotinasPedidos, useValue: {} },
        { provide: AgendadorRotinasWebhooks, useValue: {} },
        logs.substituicao,
      ],
    );
    // Um proxy confiável à frente: o IP real vem do X-Forwarded-For (RF07).
    app.set('trust proxy', 1);
    await pararWorker(app.get(CicloPedidosProcessador));
    await pararWorker(app.get(ManutencaoPedidosProcessador));
    await pararWorker(app.get(WebhooksProcessador));
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
  });

  afterAll(async () => {
    await app.close();
    await receptor.parar();
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    const limites = await redis.keys('limite:*');
    if (limites.length > 0) await redis.del(...limites);
    receptor.recebidas.length = 0;
    receptor.rota = () => ({ status: 200, corpo: 'ok' });
    numeros.tentativas.clear();
    numeros.proximos = [];
    ({ organizacaoId, usuarioId } = await criarOrganizacao());
    const definir = app.get(DefinirPrecoNivelCasoDeUso);
    for (const [nivel, preco] of [
      ['BRONZE', 900],
      ['SILVER', 1300],
      ['GOLD', 1900],
    ] as const) {
      await definir.executar({ nivel, precoCentavos: preco, usuarioId });
    }
  });

  afterEach(() => {
    logs.linhas.length = 0;
  });

  async function criarOrganizacao(): Promise<{ organizacaoId: string; usuarioId: string }> {
    const agora = new Date();
    const usuario = randomUUID();
    const organizacao = randomUUID();
    await prisma.usuario.create({
      data: {
        id: usuario,
        nome: 'Ana Admin',
        email: `ana-${usuario}@exemplo.com.br`,
        status: 'ATIVO',
        emailConfirmadoEm: agora,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await prisma.organizacao.create({
      data: {
        id: organizacao,
        nome: 'Loja Exemplo',
        documentoTipo: 'CNPJ',
        documentoNumero: '11444777000161',
        emailContato: 'contato@exemplo.com.br',
        status: 'ATIVA',
        criadaPorUsuarioId: usuario,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await prisma.membro.create({
      data: {
        id: randomUUID(),
        organizacaoId: organizacao,
        usuarioId: usuario,
        perfil: 'ADMIN',
        status: 'ATIVO',
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await app.get(AjustarSaldoCasoDeUso).executar({
      organizacaoId: organizacao,
      valor: Dinheiro.deCentavos(100_000n),
      motivo: 'Saldo de teste',
      autor: { tipo: 'SISTEMA', id: null },
      ajusteId: randomUUID(),
    });
    return { organizacaoId: organizacao, usuarioId: usuario };
  }

  async function criarChave(
    escopos: EscopoChaveApi[] = ['NUMEROS_COMPRAR', 'PEDIDOS_LER', 'CARTEIRA_LER'],
    ipsPermitidos: string[] = [],
    organizacao = organizacaoId,
    usuario = usuarioId,
  ): Promise<{ id: string; chave: string }> {
    const criada = await app.get(CriarChaveApiCasoDeUso).executar({
      organizacaoId: organizacao,
      usuarioId: usuario,
      nome: 'Integração de teste',
      escopos,
      ipsPermitidos,
    });
    return { id: criada.visao.id, chave: criada.chave };
  }

  function publica(metodo: 'get' | 'post', caminho: string, chave?: string, ip = IP_CLIENTE) {
    const requisicao = http(app)[metodo](`/v1/publica${caminho}`).set('X-Forwarded-For', ip);
    return chave === undefined ? requisicao : requisicao.set('Authorization', `Bearer ${chave}`);
  }

  async function criarWebhook(eventos: TipoEventoWebhook[] = ['pedido.codigo_recebido']) {
    return app.get(CriarWebhookCasoDeUso).executar({
      organizacaoId,
      usuarioId,
      url: urlReceptor,
      eventos,
    });
  }

  async function entregar(entregaId: string, tentativaDoCiclo = 1, tentativasDoCiclo = 8) {
    return app
      .get(EntregarWebhookCasoDeUso)
      .executar({ entregaId, tentativaDoCiclo, tentativasDoCiclo });
  }

  // ------------------------------------------------------------------ chaves (RF01 a RF12)

  it('RF01, RF02: no banco só prefixo e hash; a auditoria registra a criação', async () => {
    const { id, chave } = await criarChave();
    expect(chave).toMatch(/^wsms_[0-9a-f]{12}_[A-Za-z0-9_-]{43}$/);
    const linha = await prisma.chaveApi.findUniqueOrThrow({ where: { id } });
    const segredo = chave.split('_').slice(2).join('_');
    expect(JSON.stringify(linha)).not.toContain(segredo);
    expect(linha.hashSegredo).toMatch(/^[0-9a-f]{64}$/);
    expect(
      await prisma.auditoria.count({ where: { acao: 'integracoes.chave_criada', recursoId: id } }),
    ).toBe(1);
  });

  it('RF05, RF06, RF03: chave válida lê o saldo; segredo trocado, prefixo inexistente, formato errado e revogada dão o mesmo 401', async () => {
    const { id, chave } = await criarChave();
    const saldo = await publica('get', '/carteira/saldo', chave);
    expect(saldo.status).toBe(200);
    expect(saldo.body).toEqual({ saldoDisponivelCentavos: 100_000, saldoReservadoCentavos: 0 });

    const ultimo = chave.at(-1) === 'A' ? 'B' : 'A';
    const invalidas = [
      `${chave.slice(0, -1)}${ultimo}`,
      chave.replace(/^wsms_[0-9a-f]{12}/, 'wsms_000000000000'),
      'wsms_curta',
    ];
    for (const invalida of invalidas) {
      const resposta = await publica('get', '/carteira/saldo', invalida);
      expect([resposta.status, (resposta.body as { codigo: string }).codigo]).toEqual([
        401,
        'API_CHAVE_INVALIDA',
      ]);
    }

    await app.get(RevogarChaveApiCasoDeUso).executar({ organizacaoId, chaveId: id, usuarioId });
    const revogada = await publica('get', '/carteira/saldo', chave);
    expect([revogada.status, (revogada.body as { codigo: string }).codigo]).toEqual([
      401,
      'API_CHAVE_INVALIDA',
    ]);
  });

  it('RF04: a 21ª chave ativa é recusada', async () => {
    for (let i = 0; i < 20; i += 1) await criarChave();
    await expect(criarChave()).rejects.toMatchObject({ codigo: 'API_LIMITE_CHAVES' });
  });

  it('RF07: IP fora da lista responde 403 e vai para o log com o prefixo', async () => {
    const { chave } = await criarChave(['CARTEIRA_LER'], ['203.0.113.0/24']);
    const resposta = await publica('get', '/carteira/saldo', chave, '198.51.100.7');
    expect([resposta.status, (resposta.body as { codigo: string }).codigo]).toEqual([
      403,
      'API_IP_NAO_PERMITIDO',
    ]);
    const prefixo = chave.split('_').slice(0, 2).join('_');
    expect(logs.linhas.join('')).toContain(prefixo);
    expect(logs.linhas.join('')).not.toContain(chave);
    expect((await publica('get', '/carteira/saldo', chave, '203.0.113.9')).status).toBe(200);
  });

  it('RF08: escopo faltando responde 403', async () => {
    const { chave } = await criarChave(['PEDIDOS_LER']);
    const resposta = await publica('post', '/pedidos', chave)
      .set('Idempotency-Key', randomUUID())
      .send({ nivel: 'SILVER' });
    expect([resposta.status, (resposta.body as { codigo: string }).codigo]).toEqual([
      403,
      'API_ESCOPO_INSUFICIENTE',
    ]);
  });

  it('RF09: criador rebaixado para Operador faz a chave responder 401', async () => {
    const { chave } = await criarChave();
    await prisma.membro.updateMany({ where: { usuarioId }, data: { perfil: 'OPERADOR' } });
    const resposta = await publica('get', '/precos', chave);
    expect([resposta.status, (resposta.body as { codigo: string }).codigo]).toEqual([
      401,
      'API_CHAVE_INVALIDA',
    ]);
  });

  it('RF10: a 121ª requisição no minuto e a 31ª falha do IP respondem 429 com Retry-After', async () => {
    const { chave } = await criarChave();
    for (let i = 0; i < 120; i += 1) {
      expect((await publica('get', '/precos', chave)).status).toBe(200);
    }
    const excedida = await publica('get', '/precos', chave);
    expect(excedida.status).toBe(429);
    expect(excedida.headers['retry-after']).toBeDefined();

    for (let i = 0; i < 30; i += 1) {
      expect((await publica('get', '/precos', 'wsms_errada', '192.0.2.50')).status).toBe(401);
    }
    const bloqueada = await publica('get', '/precos', 'wsms_errada', '192.0.2.50');
    expect(bloqueada.status).toBe(429);
    expect(bloqueada.headers['retry-after']).toBeDefined();
  });

  it('RF11: duas requisições no mesmo minuto gravam o último uso uma vez', async () => {
    const { id, chave } = await criarChave();
    await publica('get', '/precos', chave);
    const primeiro = await prisma.chaveApi.findUniqueOrThrow({ where: { id } });
    await publica('get', '/precos', chave);
    const segundo = await prisma.chaveApi.findUniqueOrThrow({ where: { id } });
    expect(primeiro.ultimoUsoEm).not.toBeNull();
    expect(segundo.ultimoUsoEm).toEqual(primeiro.ultimoUsoEm);
    expect(segundo.ultimoUsoIp).toBe(IP_CLIENTE);
  });

  it('RF12: cookie nas rotas públicas não vale; Bearer nas rotas do app também não', async () => {
    const soCookie = await http(app)
      .post('/v1/publica/pedidos')
      .set('Cookie', 'wabazsms_sessao=qualquer')
      .set('Idempotency-Key', randomUUID())
      .send({ nivel: 'SILVER' });
    expect([soCookie.status, (soCookie.body as { codigo: string }).codigo]).toEqual([
      401,
      'API_CHAVE_AUSENTE',
    ]);
    const { chave } = await criarChave();
    const app2 = await http(app).get('/v1/pedidos').set('Authorization', `Bearer ${chave}`);
    expect([app2.status, (app2.body as { codigo: string }).codigo]).toEqual([
      401,
      'IDENTIDADE_NAO_AUTENTICADO',
    ]);
  });

  // ------------------------------------------------------------------ rotas públicas (RF13 a RF16)

  it('RF13, RF15, RF16: cria com Idempotency-Key, repete a resposta e audita com a chave', async () => {
    const { id, chave } = await criarChave();
    const semChave = await publica('post', '/pedidos', chave).send({ nivel: 'SILVER' });
    expect([semChave.status, (semChave.body as { codigo: string }).codigo]).toEqual([
      400,
      'IDEMPOTENCIA_CHAVE_AUSENTE',
    ]);
    const comCampoExtra = await publica('post', '/pedidos', chave)
      .set('Idempotency-Key', randomUUID())
      .send({ nivel: 'SILVER', ativacaoWaba: { wabaId: randomUUID(), nomeExibicao: 'Loja' } });
    expect(comCampoExtra.status).toBe(400);

    const idempotencia = randomUUID();
    const criado = await publica('post', '/pedidos', chave)
      .set('Idempotency-Key', idempotencia)
      .send({ nivel: 'SILVER' });
    expect(criado.status).toBe(201);
    const pedido = criado.body as { id: string; origem: string; status: string };
    expect(pedido).toMatchObject({ origem: 'API', status: 'AGUARDANDO_CODIGO' });
    expect(JSON.stringify(criado.body)).not.toMatch(/provedor|fornecedor|custo/i);

    const repetido = await publica('post', '/pedidos', chave)
      .set('Idempotency-Key', idempotencia)
      .send({ nivel: 'SILVER' });
    expect(repetido.headers['idempotent-replayed']).toBe('true');
    expect(repetido.body).toEqual(criado.body);
    expect(await prisma.pedido.count({ where: { organizacaoId } })).toBe(1);

    const saldo = await publica('get', '/carteira/saldo', chave);
    expect(saldo.body).toMatchObject({ saldoReservadoCentavos: 1300 });
    const auditoria = await prisma.auditoria.findFirstOrThrow({
      where: { acao: 'pedido.criado', recursoId: pedido.id },
    });
    expect(auditoria).toMatchObject({ atorTipo: 'CHAVE_API', atorId: id });
  });

  it('RF14: lista só a organização da chave; pedido de outra organização dá 404', async () => {
    const { chave } = await criarChave();
    const outra = await criarOrganizacao();
    const chaveOutra = await criarChave(undefined, [], outra.organizacaoId, outra.usuarioId);
    const daOutra = await publica('post', '/pedidos', chaveOutra.chave)
      .set('Idempotency-Key', randomUUID())
      .send({ nivel: 'GOLD' });
    await publica('post', '/pedidos', chave)
      .set('Idempotency-Key', randomUUID())
      .send({ nivel: 'BRONZE' });

    const lista = await publica('get', '/pedidos?nivel=BRONZE', chave);
    expect(lista.status).toBe(200);
    expect((lista.body as { total: number }).total).toBe(1);
    const alheio = await publica('get', `/pedidos/${(daOutra.body as { id: string }).id}`, chave);
    expect([alheio.status, (alheio.body as { codigo: string }).codigo]).toEqual([
      404,
      'PEDIDO_NAO_ENCONTRADO',
    ]);
    const precos = await publica('get', '/precos', chave);
    expect((precos.body as { itens: unknown[] }).itens).toHaveLength(3);
  });

  // ------------------------------------------------------------------ webhooks (RF17 a RF28)

  it('RF17: o banco guarda só o segredo cifrado; URL com usuário e senha é recusada', async () => {
    const { visao, segredo } = await criarWebhook();
    const linha = await prisma.webhookSaida.findUniqueOrThrow({ where: { id: visao.id } });
    expect(linha.segredoCifrado).not.toContain(segredo);
    expect(JSON.stringify(linha)).not.toContain(segredo.slice(6));
    await expect(
      app.get(CriarWebhookCasoDeUso).executar({
        organizacaoId,
        usuarioId,
        url: 'https://user:pw@x.com/hook',
        eventos: ['pedido.cancelado'],
      }),
    ).rejects.toMatchObject({ codigo: 'WEBHOOK_URL_NAO_PERMITIDA' });
  });

  it('RF19: o 11º webhook é recusado', async () => {
    for (let i = 0; i < 10; i += 1) await criarWebhook();
    await expect(criarWebhook()).rejects.toMatchObject({ codigo: 'WEBHOOK_LIMITE' });
  });

  it('RF20, RF21, RF28: codigo_recebido cria uma entrega por inscrito com o mesmo evento; o receptor confere a assinatura', async () => {
    const inscrito1 = await criarWebhook(['pedido.codigo_recebido']);
    const inscrito2 = await criarWebhook(['pedido.codigo_recebido', 'pedido.numero_obtido']);
    await criarWebhook(['pedido.cancelado']);
    const { chave } = await criarChave();
    const criado = await publica('post', '/pedidos', chave)
      .set('Idempotency-Key', randomUUID())
      .send({ nivel: 'SILVER' });
    const pedidoId = (criado.body as { id: string }).id;

    // numero_obtido: só o inscrito2; o corpo não leva código nem fornecedor.
    await esperar(async () => (await prisma.entregaWebhook.count()) === 1);
    const numeroObtido = await prisma.entregaWebhook.findFirstOrThrow();
    expect(numeroObtido.webhookId).toBe(inscrito2.visao.id);
    expect(numeroObtido.corpo).not.toContain('codigoRecebido');
    expect(numeroObtido.corpo).not.toMatch(/provedor|fornecedor|custo/i);

    const linha = await prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId } });
    numeros.entregarCodigo(linha.tentativaAtualId ?? '', '482915');
    await app
      .get(RegistrarCodigoPedidoCasoDeUso)
      .executar({ pedidoId, tentativaId: linha.tentativaAtualId ?? '' });
    await esperar(
      async () =>
        (await prisma.entregaWebhook.count({ where: { tipoEvento: 'pedido.codigo_recebido' } })) ===
        2,
    );
    const entregas = await prisma.entregaWebhook.findMany({
      where: { tipoEvento: 'pedido.codigo_recebido' },
    });
    expect(new Set(entregas.map((entrega) => entrega.eventoId)).size).toBe(1);
    expect(new Set(entregas.map((entrega) => entrega.webhookId))).toEqual(
      new Set([inscrito1.visao.id, inscrito2.visao.id]),
    );

    const entrega1 = entregas.find((entrega) => entrega.webhookId === inscrito1.visao.id);
    expect(await entregar(entrega1?.id ?? '')).toBe('ENTREGUE');
    const recebida = receptor.recebidas.at(-1);
    const timestamp = String(recebida?.cabecalhos['x-wabazsms-timestamp']);
    const esperada = createHmac('sha256', inscrito1.segredo)
      .update(`${timestamp}.${recebida?.corpo ?? ''}`)
      .digest('hex');
    expect(recebida?.cabecalhos).toMatchObject({
      'x-wabazsms-evento': 'pedido.codigo_recebido',
      'x-wabazsms-evento-id': entrega1?.eventoId,
      'x-wabazsms-entrega-id': entrega1?.id,
      'x-wabazsms-assinatura': `v1=${esperada}`,
      'user-agent': 'WabazSMS-Webhooks/1',
    });
    expect(JSON.parse(recebida?.corpo ?? '{}')).toMatchObject({
      tipo: 'pedido.codigo_recebido',
      dados: { pedido: { id: pedidoId, codigoRecebido: '482915' } },
    });
    // RF28: o código nunca vai para o log.
    expect(logs.linhas.join('')).not.toContain('482915');
  });

  it('RF22, RF23, RF25: 302 é falha sem seguir; 8 tentativas terminam FALHOU; reenvio manda o mesmo evento e corpo', async () => {
    const { visao } = await criarWebhook();
    const { entregaId } = await app
      .get(TestarWebhookCasoDeUso)
      .executar({ organizacaoId, webhookId: visao.id });

    receptor.rota = () => ({ status: 302, corpo: 'redirecionando' });
    // Sem sucesso e com tentativa sobrando, o caso de uso lança para a fila repetir.
    await expect(entregar(entregaId, 1)).rejects.toBeInstanceOf(TentativaWebhookSemSucesso);
    receptor.rota = () => ({ status: 500, corpo: 'erro' });
    for (let tentativa = 2; tentativa < 8; tentativa += 1) {
      await expect(entregar(entregaId, tentativa)).rejects.toBeInstanceOf(
        TentativaWebhookSemSucesso,
      );
    }
    expect(await entregar(entregaId, 8)).toBe('FALHOU');
    const tentativas = await prisma.tentativaEntregaWebhook.findMany({
      where: { entregaId },
      orderBy: { numero: 'asc' },
    });
    expect(tentativas.map((tentativa) => tentativa.statusHttp)).toEqual([
      302, 500, 500, 500, 500, 500, 500, 500,
    ]);
    expect(tentativas.every((tentativa) => tentativa.duracaoMs >= 0)).toBe(true);
    expect(receptor.recebidas).toHaveLength(8);

    const primeiro = receptor.recebidas[0];
    receptor.rota = () => ({ status: 200, corpo: 'ok' });
    await app
      .get(ReenviarEntregaWebhookCasoDeUso)
      .executar({ organizacaoId, webhookId: visao.id, entregaId });
    expect(await entregar(entregaId, 1)).toBe('ENTREGUE');
    const reenviada = receptor.recebidas.at(-1);
    expect(reenviada?.cabecalhos['x-wabazsms-evento-id']).toBe(
      primeiro?.cabecalhos['x-wabazsms-evento-id'],
    );
    expect(reenviada?.corpo).toBe(primeiro?.corpo);
    expect(await prisma.tentativaEntregaWebhook.count({ where: { entregaId } })).toBe(9);
  });

  it('RF19, RF26: rotacionar troca o segredo das próximas entregas; testar entrega webhook.teste', async () => {
    const { visao, segredo: antigo } = await criarWebhook();
    const { segredo: novo } = await app
      .get(RotacionarSegredoWebhookCasoDeUso)
      .executar({ organizacaoId, webhookId: visao.id, usuarioId });
    const { entregaId } = await app
      .get(TestarWebhookCasoDeUso)
      .executar({ organizacaoId, webhookId: visao.id });
    expect(await entregar(entregaId)).toBe('ENTREGUE');
    const recebida = receptor.recebidas.at(-1);
    const conteudo = `${String(recebida?.cabecalhos['x-wabazsms-timestamp'])}.${recebida?.corpo ?? ''}`;
    const assinatura = String(recebida?.cabecalhos['x-wabazsms-assinatura']);
    expect(assinatura).toBe(`v1=${createHmac('sha256', novo).update(conteudo).digest('hex')}`);
    expect(assinatura).not.toBe(
      `v1=${createHmac('sha256', antigo).update(conteudo).digest('hex')}`,
    );
    expect(JSON.parse(recebida?.corpo ?? '{}')).toMatchObject({
      tipo: 'webhook.teste',
      dados: { mensagem: 'Teste de webhook do WabazSMS.' },
    });
  });

  it('RF24: dez entregas FALHOU seguidas desativam o webhook, notificam os Admins e param as entregas', async () => {
    const { visao } = await criarWebhook(['pedido.numero_obtido']);
    receptor.rota = () => ({ status: 500, corpo: 'erro' });
    const testar = app.get(TestarWebhookCasoDeUso);
    for (let i = 0; i < 10; i += 1) {
      const { entregaId } = await testar.executar({ organizacaoId, webhookId: visao.id });
      expect(await entregar(entregaId, 1, 1)).toBe('FALHOU');
    }
    const webhook = await prisma.webhookSaida.findUniqueOrThrow({ where: { id: visao.id } });
    expect(webhook).toMatchObject({ ativo: false, falhasSeguidas: 10 });
    expect(webhook.desativadoMotivo).not.toBeNull();
    expect(
      await prisma.notificacao.count({ where: { tipo: 'integracoes.webhook_desativado' } }),
    ).toBe(1);
    expect(
      await prisma.auditoria.count({
        where: { acao: 'integracoes.webhook_desativado', atorTipo: 'SISTEMA' },
      }),
    ).toBe(1);

    const antes = await prisma.entregaWebhook.count();
    const { chave } = await criarChave();
    await publica('post', '/pedidos', chave)
      .set('Idempotency-Key', randomUUID())
      .send({ nivel: 'SILVER' });
    await esperarMs(300);
    expect(await prisma.entregaWebhook.count()).toBe(antes);
  });

  it('RF27: sem rede privada, um host que resolve para 127.0.0.1 não recebe conexão', async () => {
    const cliente = new ClienteHttpWebhookNode(new ValidadorDestinoBlockList(), {
      ...OPCOES_TESTE,
      redePrivadaPermitida: false,
    });
    const resultado = await cliente.enviar({
      url: urlReceptor.replace('127.0.0.1', 'localhost'),
      corpo: '{}',
      cabecalhos: { 'Content-Type': 'application/json' },
      tempoLimiteMs: 1_000,
    });
    expect(resultado).toMatchObject({ statusHttp: null, erro: ERRO_DESTINO_NAO_PERMITIDO });
    expect(receptor.recebidas).toHaveLength(0);
  });

  it('CHECK do banco recusa escopos vazios e erro de tentativa com mais de 300 caracteres', async () => {
    const { id } = await criarChave();
    await expect(
      prisma.chaveApi.update({ where: { id }, data: { escopos: [] } }),
    ).rejects.toThrow();
    const { visao } = await criarWebhook();
    const { entregaId } = await app
      .get(TestarWebhookCasoDeUso)
      .executar({ organizacaoId, webhookId: visao.id });
    await expect(
      prisma.tentativaEntregaWebhook.create({
        data: {
          id: randomUUID(),
          entregaId,
          numero: 1,
          duracaoMs: 1,
          erro: 'x'.repeat(301),
          iniciadaEm: new Date(),
        },
      }),
    ).rejects.toThrow();
  });
});
