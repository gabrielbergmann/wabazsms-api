import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Redis } from 'ioredis';
import type { Response } from 'supertest';
import { EnviadorEmailFalso, tokenDoEmail } from '../../../test/falsos/enviador-email';
import {
  desafioPkce,
  ESTADO_EXTENSAO,
  ID_EXTENSAO,
  OUTRA_EXTENSAO,
  VERIFICADOR_EXTENSAO,
} from '../../../test/falsos/extensao';
import { RoboFalso } from '../../../test/falsos/identidade';
import { NumerosFalsos } from '../../../test/falsos/pedidos';
import { capturarLogs } from '../../../test/integracao/capturar-logs';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import { http } from '../../../test/integracao/http';
import {
  type Agente,
  cadastrar,
  codigoTotp,
  COOKIE_SESSAO,
  cookieDe,
  corpo,
  entrar,
  navegador,
  passoAtual,
  sha256,
} from '../../../test/integracao/identidade';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { pararWorker } from '../../../test/integracao/parar-worker';
import { ENVIADOR_EMAIL } from '../../compartilhado/aplicacao/enviador-email.porta';
import { Dinheiro } from '../../compartilhado/dominio/dinheiro';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../../compartilhado/infraestrutura/redis/redis.modulo';
import { AjustarSaldoCasoDeUso } from '../carteira/aplicacao/casos-de-uso/ajustar-saldo.caso-de-uso';
import { BloquearUsuarioCasoDeUso } from '../identidade/aplicacao/casos-de-uso/bloquear-usuario.caso-de-uso';
import { VERIFICADOR_ROBO } from '../identidade/aplicacao/portas/verificador-robo.porta';
import { DesativarMembroCasoDeUso } from '../organizacoes/aplicacao/casos-de-uso/desativar-membro.caso-de-uso';
import { RemoverMembroCasoDeUso } from '../organizacoes/aplicacao/casos-de-uso/remover-membro.caso-de-uso';
import { CriarPedidoCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { DefinirPrecoNivelCasoDeUso } from '../pedidos/aplicacao/casos-de-uso/definir-preco-nivel.caso-de-uso';
import { NUMEROS_PORTA } from '../pedidos/aplicacao/portas/numeros.porta';
import {
  AgendadorRotinasPedidos,
  CicloPedidosProcessador,
  ManutencaoPedidosProcessador,
} from '../pedidos/infraestrutura/filas/pedidos.processadores';
import { OPCOES_EXTENSAO, type OpcoesExtensao } from './aplicacao/opcoes-extensao';

/**
 * Extensão de navegador ponta a ponta contra PostgreSQL e Redis reais (spec 012). Números
 * FALSOS em memória: nunca chama provedor.
 */

interface Conta {
  agente: Agente;
  email: string;
  usuarioId: string;
  organizacaoId: string;
}

const codigoErro = (resposta: Response): [number, unknown] => [
  resposta.status,
  corpo(resposta)['codigo'],
];

function texto(valor: unknown): string {
  if (typeof valor !== 'string') throw new Error('esperava texto');
  return valor;
}

describe('Extensão de navegador (integração com PostgreSQL e Redis)', () => {
  const opcoes: OpcoesExtensao = { idsAceitos: [ID_EXTENSAO, OUTRA_EXTENSAO] };
  const emails = new EnviadorEmailFalso();
  const logs = capturarLogs();
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;

  beforeAll(async () => {
    app = await criarAplicacao(
      [],
      [
        { provide: OPCOES_EXTENSAO, useValue: opcoes },
        { provide: VERIFICADOR_ROBO, useValue: new RoboFalso() },
        { provide: ENVIADOR_EMAIL, useValue: emails },
        { provide: NUMEROS_PORTA, useValue: new NumerosFalsos({ agora: () => new Date() }) },
        { provide: AgendadorRotinasPedidos, useValue: {} },
        logs.substituicao,
      ],
    );
    await pararWorker(app.get(CicloPedidosProcessador));
    await pararWorker(app.get(ManutencaoPedidosProcessador));
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    for (const padrao of ['limite:*', 'sessao:*', 'usuario:*', 'extensao:*']) {
      const chaves = await redis.keys(padrao);
      if (chaves.length > 0) await redis.del(...chaves);
    }
    opcoes.idsAceitos = [ID_EXTENSAO, OUTRA_EXTENSAO];
    emails.mensagens.length = 0;
    logs.linhas.length = 0;
  });

  // ------------------------------------------------------------------------------- apoio

  async function liberarLimites(): Promise<void> {
    const limites = await redis.keys('limite:*');
    if (limites.length > 0) await redis.del(...limites);
  }

  async function criarConta(email = 'ana@exemplo.com'): Promise<Conta> {
    await liberarLimites();
    const agente = navegador(app);
    expect((await cadastrar(agente, { email, nome: 'Ana Teste' })).status).toBe(201);
    const [mensagem] = await emails.esperar(email, 'confirmacao_email');
    const confirmacao = await agente
      .post('/v1/autenticacao/email/confirmar')
      .send({ token: tokenDoEmail(mensagem) });
    expect(confirmacao.status).toBe(200);
    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email } });
    const membro = await prisma.membro.findFirstOrThrow({ where: { usuarioId: usuario.id } });
    return { agente, email, usuarioId: usuario.id, organizacaoId: membro.organizacaoId };
  }

  const corpoAutorizacao = (extensaoId = ID_EXTENSAO) => ({
    extensaoId,
    desafio: desafioPkce(VERIFICADOR_EXTENSAO),
    estado: ESTADO_EXTENSAO,
  });

  async function autorizar(agente: Agente): Promise<string> {
    const resposta = await agente.post('/v1/extensao/autorizacoes').send(corpoAutorizacao());
    expect(resposta.status).toBe(201);
    const retorno = new URL(texto(corpo(resposta)['enderecoRetorno']));
    return retorno.searchParams.get('codigo') ?? '';
  }

  /** A extensão chama sem cookie e com a própria origem. */
  const trocar = (codigo: string, mudancas: Record<string, string> = {}) =>
    http(app)
      .post('/v1/extensao/sessoes')
      .set('Origin', `chrome-extension://${ID_EXTENSAO}`)
      .send({ extensaoId: ID_EXTENSAO, codigo, verificador: VERIFICADOR_EXTENSAO, ...mudancas });

  async function conectar(agente: Agente): Promise<string> {
    const resposta = await trocar(await autorizar(agente));
    expect(resposta.status).toBe(201);
    return texto(corpo(resposta)['token']);
  }

  const ler = (token: string) =>
    http(app).get('/v1/extensao/pedidos').set('Authorization', `Bearer ${token}`);

  async function sessoesDe(agente: Agente): Promise<Record<string, unknown>[]> {
    const resposta = await agente.get('/v1/sessoes');
    expect(resposta.status).toBe(200);
    return corpo(resposta)['itens'] as Record<string, unknown>[];
  }

  async function prepararCompra(organizacaoId: string, usuarioId: string): Promise<void> {
    await app
      .get(DefinirPrecoNivelCasoDeUso)
      .executar({ nivel: 'SILVER', precoCentavos: 1300, usuarioId });
    await app.get(AjustarSaldoCasoDeUso).executar({
      organizacaoId,
      valor: Dinheiro.deCentavos(1_000_000n),
      motivo: 'Saldo de teste',
      autor: { tipo: 'SISTEMA', id: null },
      ajusteId: randomUUID(),
    });
  }

  async function criarPedido(
    conta: Conta,
    dados: Parameters<PrismaServico['pedido']['update']>[0]['data'] = {},
  ): Promise<string> {
    const pedido = await app.get(CriarPedidoCasoDeUso).executar({
      organizacaoId: conta.organizacaoId,
      usuarioId: conta.usuarioId,
      chaveApiId: null,
      nivel: 'SILVER',
      aceiteVendaConcluida: true,
      ativacaoWaba: null,
      ip: '203.0.113.9',
      rastreio: 'teste',
    });
    await prisma.pedido.update({ where: { id: pedido.dados.id }, data: dados });
    return pedido.dados.id;
  }

  // ------------------------------------------------------------------------- autorização

  it('RF01 e RNF01: devolve o endereço da extensão e o Redis só tem o hash, por até 60 s', async () => {
    const { agente } = await criarConta();
    const resposta = await agente.post('/v1/extensao/autorizacoes').send(corpoAutorizacao());
    expect(resposta.status).toBe(201);
    expect(resposta.headers['cache-control']).toBe('no-store');
    const retorno = new URL(texto(corpo(resposta)['enderecoRetorno']));
    expect(retorno.origin + retorno.pathname).toBe(
      `https://${ID_EXTENSAO}.chromiumapp.org/conectar`,
    );
    expect(retorno.searchParams.get('estado')).toBe(ESTADO_EXTENSAO);

    const codigo = retorno.searchParams.get('codigo') ?? '';
    const chave = `extensao:autorizacao:${sha256(codigo)}`;
    expect(await redis.keys('extensao:*')).toEqual([chave]);
    expect(await redis.get(chave)).not.toContain(codigo);
    const ttl = await redis.ttl(chave);
    expect(ttl).toBeGreaterThan(50);
    expect(ttl).toBeLessThanOrEqual(60);
  });

  it('RF01: sem sessão 401, sem permissão 403, outra origem recusada e entrada inválida 400', async () => {
    const { agente, usuarioId } = await criarConta();
    const pedir = (dados: object = corpoAutorizacao()) =>
      agente.post('/v1/extensao/autorizacoes').send(dados);

    const anonimo = navegador(app);
    expect(
      codigoErro(await anonimo.post('/v1/extensao/autorizacoes').send(corpoAutorizacao())),
    ).toEqual([401, 'IDENTIDADE_NAO_AUTENTICADO']);
    expect(codigoErro(await pedir().set('Origin', `chrome-extension://${ID_EXTENSAO}`))).toEqual([
      403,
      'SEGURANCA_ORIGEM_NAO_PERMITIDA',
    ]);
    expect((await pedir({ ...corpoAutorizacao(), enderecoRetorno: 'https://x.com' })).status).toBe(
      400,
    );
    await prisma.membro.updateMany({ where: { usuarioId }, data: { status: 'DESATIVADO' } });
    expect((await pedir()).status).toBe(403);
    expect(await redis.keys('extensao:*')).toEqual([]);
  });

  it('RF02: id fora da lista ou lista vazia não grava nada', async () => {
    const { agente } = await criarConta();
    const esperado = [403, 'EXTENSAO_NAO_RECONHECIDA'];
    const pedir = (id: string) =>
      agente.post('/v1/extensao/autorizacoes').send(corpoAutorizacao(id));
    expect(codigoErro(await pedir('a'.repeat(32)))).toEqual(esperado);
    opcoes.idsAceitos = [];
    expect(codigoErro(await pedir(ID_EXTENSAO))).toEqual(esperado);
    expect(await redis.keys('extensao:*')).toEqual([]);
  });

  // ------------------------------------------------------------------------------- troca

  it('RF03 e RF15: cria a sessão na organização autorizada, mesmo trocando de organização no app', async () => {
    const ana = await criarConta();
    const bia = await criarConta('bia@exemplo.com');
    const agora = new Date();
    await prisma.membro.create({
      data: {
        id: randomUUID(),
        organizacaoId: bia.organizacaoId,
        usuarioId: ana.usuarioId,
        perfil: 'OPERADOR',
        status: 'ATIVO',
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    const codigo = await autorizar(ana.agente);
    const troca = await ana.agente
      .put('/v1/sessao/organizacao-ativa')
      .send({ organizacaoId: bia.organizacaoId });
    expect(troca.status).toBe(200);

    const resposta = await trocar(codigo);
    expect(resposta.status).toBe(201);
    expect(resposta.headers['cache-control']).toBe('no-store');
    expect(resposta.headers['set-cookie']).toBeUndefined();
    expect(Object.keys(corpo(resposta)).sort()).toEqual([
      'expiraEm',
      'organizacao',
      'token',
      'usuario',
    ]);
    const token = texto(corpo(resposta)['token']);
    const guardada: unknown = JSON.parse((await redis.get(`sessao:${sha256(token)}`)) ?? 'null');
    expect(guardada).toMatchObject({
      tipo: 'EXTENSAO',
      extensaoId: ID_EXTENSAO,
      usuarioId: ana.usuarioId,
      organizacaoAtivaId: ana.organizacaoId,
    });
    expect(
      await prisma.auditoria.findMany({ where: { acao: 'extensao.conectada' } }),
    ).toMatchObject([
      {
        atorId: ana.usuarioId,
        organizacaoId: ana.organizacaoId,
        dados: { extensaoId: ID_EXTENSAO },
      },
    ]);
  });

  it('RF04: código repetido, vencido, de outra extensão ou com verificador errado dá o mesmo erro', async () => {
    const { agente } = await criarConta();
    const usado = await autorizar(agente);
    expect((await trocar(usado)).status).toBe(201);
    const vencido = await autorizar(agente);
    await redis.del(`extensao:autorizacao:${sha256(vencido)}`);
    const errado = await autorizar(agente);
    const deOutra = await autorizar(agente);

    const recusas = [
      await trocar(usado),
      await trocar(vencido),
      await trocar(errado, { verificador: 'v'.repeat(43) }),
      await trocar(errado),
      await trocar(deOutra, { extensaoId: OUTRA_EXTENSAO }),
      await trocar(deOutra),
    ];
    for (const recusa of recusas) {
      expect(codigoErro(recusa)).toEqual([400, 'EXTENSAO_AUTORIZACAO_INVALIDA']);
    }
    expect(new Set(recusas.map((recusa) => corpo(recusa)['detail'])).size).toBe(1);
  });

  it('RF05: bloqueio, saída do app ou encerramento da sessão entre as etapas anula a autorização', async () => {
    const esperado = [400, 'EXTENSAO_AUTORIZACAO_INVALIDA'];
    const ana = await criarConta();
    const bloqueada = await autorizar(ana.agente);
    await prisma.usuario.update({
      where: { id: ana.usuarioId },
      data: {
        status: 'BLOQUEADO',
        bloqueadoEm: new Date(),
        bloqueioMotivo: 'Bloqueio de teste da integração',
      },
    });
    expect(codigoErro(await trocar(bloqueada))).toEqual(esperado);

    const bia = await criarConta('bia@exemplo.com');
    const codigo = await autorizar(bia.agente);
    expect((await bia.agente.post('/v1/autenticacao/sair')).status).toBe(204);
    expect(codigoErro(await trocar(codigo))).toEqual(esperado);
  });

  it('RNF05: duas trocas simultâneas criam uma sessão só', async () => {
    const { agente } = await criarConta();
    const codigo = await autorizar(agente);
    const respostas = await Promise.all([trocar(codigo), trocar(codigo)]);
    expect(respostas.map(({ status }) => status).sort()).toEqual([201, 400]);
    const daExtensao = (await sessoesDe(agente)).filter(({ tipo }) => tipo === 'EXTENSAO');
    expect(daExtensao).toHaveLength(1);
  });

  // ------------------------------------------------------------------------------ sessão

  it('RF06: o token da extensão não serve no app, nem o do app na extensão', async () => {
    const { agente, email } = await criarConta();
    const token = await conectar(agente);
    const naoAutenticado = [401, 'IDENTIDADE_NAO_AUTENTICADO'];
    const bearer = `Bearer ${token}`;

    for (const rota of ['/v1/sessao', '/v1/carteira', '/v1/sessoes']) {
      const cookie = await http(app).get(rota).set('Cookie', `${COOKIE_SESSAO}=${token}`);
      expect(codigoErro(cookie)).toEqual(naoAutenticado);
      expect(codigoErro(await http(app).get(rota).set('Authorization', bearer))).toEqual(
        naoAutenticado,
      );
    }
    const compra = await http(app)
      .post('/v1/pedidos')
      .set('Origin', 'http://localhost:5180')
      .set('Authorization', bearer)
      .set('Idempotency-Key', randomUUID())
      .send({ nivel: 'SILVER', aceiteVendaConcluida: true });
    expect(codigoErro(compra)).toEqual(naoAutenticado);

    await liberarLimites();
    const login = await entrar(navegador(app), email);
    const tokenApp = cookieDe(login, COOKIE_SESSAO)?.valor ?? '';
    expect(tokenApp).not.toBe('');
    expect(codigoErro(await ler(tokenApp))).toEqual(naoAutenticado);
    expect(codigoErro(await agente.get('/v1/extensao/pedidos'))).toEqual(naoAutenticado);
    expect((await ler(token)).status).toBe(200);
  });

  it('RF08: toda ação que encerra as sessões do usuário derruba a extensão', async () => {
    const admin = await criarConta('admin@exemplo.com');
    const ator = {
      organizacaoId: admin.organizacaoId,
      usuarioId: admin.usuarioId,
      ip: '203.0.113.9',
      rastreio: 'teste',
    };

    const acoes: Record<string, (conta: Conta) => Promise<void>> = {
      'encerrar outras': async ({ agente }) => {
        expect((await agente.post('/v1/sessoes/encerrar-outras')).status).toBe(204);
      },
      'ativar 2FA': async ({ agente }) => {
        const configuracao = await agente.post('/v1/conta/dois-fatores/configuracao');
        const segredo = texto(corpo(configuracao)['segredoBase32']);
        const ativacao = await agente
          .post('/v1/conta/dois-fatores/ativar')
          .send({ codigo: codigoTotp(segredo, passoAtual()) });
        expect(ativacao.status).toBe(200);
      },
      'redefinir senha': async ({ email }) => {
        await navegador(app)
          .post('/v1/autenticacao/senha/esqueci')
          .send({ email, tokenTurnstile: 'redefinicao' });
        const [mensagem] = await emails.esperar(email, 'redefinicao_senha');
        const redefinida = await navegador(app)
          .post('/v1/autenticacao/senha/redefinir')
          .send({ token: tokenDoEmail(mensagem), novaSenha: 'nova-senha-de-teste-integracao' });
        expect(redefinida.status).toBe(204);
      },
      'bloquear usuário': async ({ usuarioId }) => {
        await app
          .get(BloquearUsuarioCasoDeUso)
          .executar({ usuarioId, autorUsuarioId: admin.usuarioId, motivo: 'Bloqueio de teste' });
      },
      'desativar membro': async ({ usuarioId }) => {
        await app
          .get(DesativarMembroCasoDeUso)
          .executar({ ator, membroId: await entrarNaEquipe(usuarioId) });
      },
      'remover membro': async ({ usuarioId }) => {
        await app
          .get(RemoverMembroCasoDeUso)
          .executar({ ator, membroId: await entrarNaEquipe(usuarioId) });
      },
    };

    async function entrarNaEquipe(usuarioId: string): Promise<string> {
      const agora = new Date();
      const membro = await prisma.membro.create({
        data: {
          id: randomUUID(),
          organizacaoId: admin.organizacaoId,
          usuarioId,
          perfil: 'OPERADOR',
          status: 'ATIVO',
          criadoEm: agora,
          atualizadoEm: agora,
        },
      });
      return membro.id;
    }

    let indice = 0;
    for (const [nome, agir] of Object.entries(acoes)) {
      indice += 1;
      const conta = await criarConta(`pessoa${String(indice)}@exemplo.com`);
      const token = await conectar(conta.agente);
      expect([nome, (await ler(token)).status]).toEqual([nome, 200]);
      await agir(conta);
      expect([nome, (await ler(token)).status]).toEqual([nome, 401]);
    }
  });

  it('RF09: lista o tipo, encerra pela lista e lê sessão antiga, sem tipo, como APP', async () => {
    const { agente, usuarioId } = await criarConta();
    // Sessão gravada antes da spec 012: sem `tipo` nem `extensaoId`.
    const [hash = ''] = await redis.smembers(`usuario:${usuarioId}:sessoes`);
    const antiga = JSON.parse((await redis.get(`sessao:${hash}`)) ?? '{}') as Record<
      string,
      unknown
    >;
    delete antiga['tipo'];
    delete antiga['extensaoId'];
    await redis.set(`sessao:${hash}`, JSON.stringify(antiga), 'KEEPTTL');

    const token = await conectar(agente);
    const sessoes = await sessoesDe(agente);
    expect(sessoes.map(({ tipo }) => tipo).sort()).toEqual(['APP', 'EXTENSAO']);

    const daExtensao = sessoes.find(({ tipo }) => tipo === 'EXTENSAO');
    const encerrada = await agente.delete(`/v1/sessoes/${texto(daExtensao?.['id'])}`);
    expect(encerrada.status).toBe(204);
    expect((await ler(token)).status).toBe(401);
    expect((await agente.get('/v1/sessao')).status).toBe(200);
  });

  it('RF10, RF11 e RF15: desconectar encerra só a da extensão; sair do app não a encerra', async () => {
    const { agente } = await criarConta();
    const primeira = await conectar(agente);
    const segunda = await conectar(agente);
    const desconectada = await http(app)
      .delete('/v1/extensao/sessao')
      .set('Origin', `chrome-extension://${ID_EXTENSAO}`)
      .set('Authorization', `Bearer ${primeira}`);
    expect(desconectada.status).toBe(204);
    expect((await ler(primeira)).status).toBe(401);
    expect((await ler(segunda)).status).toBe(200);
    expect((await agente.get('/v1/sessao')).status).toBe(200);
    expect(await prisma.auditoria.count({ where: { acao: 'extensao.desconectada' } })).toBe(1);

    expect((await agente.post('/v1/autenticacao/sair')).status).toBe(204);
    expect((await ler(segunda)).status).toBe(200);
  });

  // ----------------------------------------------------------------------------- leitura

  it('RF12 a RF14: só os abertos da organização, com os seis campos, e 403 sem acesso', async () => {
    const ana = await criarConta();
    const bia = await criarConta('bia@exemplo.com');
    await prepararCompra(ana.organizacaoId, ana.usuarioId);
    await prepararCompra(bia.organizacaoId, bia.usuarioId);
    await criarPedido(bia);
    const aguardando = await criarPedido(ana);
    const comCodigo = await criarPedido(ana, {
      status: 'CODIGO_RECEBIDO',
      codigoRecebido: '482915',
      codigoRecebidoEm: new Date(),
    });
    for (const status of ['CRIADO', 'CONCLUIDO', 'CANCELADO', 'EXPIRADO'] as const) {
      await criarPedido(ana, { status });
    }

    const token = await conectar(ana.agente);
    const resposta = await ler(token);
    expect(resposta.status).toBe(200);
    expect(resposta.headers['cache-control']).toBe('no-store');
    expect(corpo(resposta)).toEqual({
      itens: [
        {
          id: comCodigo,
          numeroTelefone: expect.stringMatching(/^\+55/),
          status: 'CODIGO_RECEBIDO',
          codigoRecebido: '482915',
          codigoRecebidoEm: expect.any(String),
          janelaExpiraEm: expect.any(String),
        },
        {
          id: aguardando,
          numeroTelefone: expect.stringMatching(/^\+55/),
          status: 'AGUARDANDO_CODIGO',
          codigoRecebido: null,
          codigoRecebidoEm: null,
          janelaExpiraEm: expect.any(String),
        },
      ],
    });

    await prisma.organizacao.update({
      where: { id: ana.organizacaoId },
      data: {
        status: 'BLOQUEADA',
        bloqueadaEm: new Date(),
        bloqueioMotivo: 'Bloqueio de teste da integração',
      },
    });
    expect((await ler(token)).status).toBe(403);
  });

  it('RF12 e RNF04: no máximo 50 pedidos, em até 200 ms no percentil 95', async () => {
    const ana = await criarConta();
    await prepararCompra(ana.organizacaoId, ana.usuarioId);
    // Com o código recebido, o pedido sai do limite de pedidos em andamento da organização.
    for (let i = 0; i < 51; i += 1) {
      await criarPedido(ana, {
        status: 'CODIGO_RECEBIDO',
        codigoRecebido: '482915',
        codigoRecebidoEm: new Date(),
      });
    }
    const token = await conectar(ana.agente);

    const tempos: number[] = [];
    for (let i = 0; i < 40; i += 1) {
      const inicio = performance.now();
      const resposta = await ler(token);
      tempos.push(performance.now() - inicio);
      expect(corpo(resposta)['itens']).toHaveLength(50);
    }
    tempos.sort((a, b) => a - b);
    expect(tempos[37]).toBeLessThanOrEqual(200);
  });

  it('RF16: a chamada 61 no minuto dá 429 com Retry-After, por sessão', async () => {
    const { agente } = await criarConta();
    const token = await conectar(agente);
    const outra = await conectar(agente);
    for (let i = 0; i < 60; i += 1) expect((await ler(token)).status).toBe(200);
    const excedida = await ler(token);
    expect(codigoErro(excedida)).toEqual([429, 'LIMITE_REQUISICOES_EXCEDIDO']);
    expect(excedida.headers['retry-after']).toBeDefined();
    expect((await ler(outra)).status).toBe(200);

    for (let i = 0; i < 10; i += 1) await trocar('x'.repeat(43));
    expect((await trocar('x'.repeat(43))).status).toBe(429);
  });

  // --------------------------------------------------------------------------- segredos

  it('RNF02: log e auditoria do fluxo completo não têm nenhum valor secreto', async () => {
    const ana = await criarConta();
    await prepararCompra(ana.organizacaoId, ana.usuarioId);
    await criarPedido(ana, {
      status: 'CODIGO_RECEBIDO',
      codigoRecebido: '739164',
      codigoRecebidoEm: new Date(),
    });
    logs.linhas.length = 0;

    const codigo = await autorizar(ana.agente);
    const conectada = await trocar(codigo);
    const token = texto(corpo(conectada)['token']);
    const recusada = await trocar(codigo);
    const lidos = await ler(token);
    expect(lidos.text).toContain('739164');
    await http(app).delete('/v1/extensao/sessao').set('Authorization', `Bearer ${token}`);
    expect((await ler(token)).status).toBe(401);

    const log = logs.linhas.join('');
    expect(log).toContain('/v1/extensao/sessoes');
    const auditoria = JSON.stringify(
      (await prisma.auditoria.findMany()).map(({ acao, dados }) => ({ acao, dados })),
    );
    for (const segredo of [
      token,
      sha256(token),
      codigo,
      VERIFICADOR_EXTENSAO,
      'chromiumapp.org',
      '739164',
    ]) {
      for (const conteudo of [log, auditoria, recusada.text]) {
        expect(conteudo).not.toContain(segredo);
      }
    }
  });
});
