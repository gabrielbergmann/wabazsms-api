import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Redis } from 'ioredis';
import { EnviadorEmailFalso, tokenDoEmail } from '../../../test/falsos/enviador-email';
import { RoboFalso } from '../../../test/falsos/identidade';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import {
  type Agente,
  cadastrar,
  COOKIE_SESSAO,
  codigoTotp,
  cookieDe,
  corpo,
  entrar,
  filaEmail,
  liberarLimiteIp,
  navegador,
  passoAtual,
  sha256,
} from '../../../test/integracao/identidade';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { ClienteSse } from '../../../test/integracao/sse';
import { ENVIADOR_EMAIL } from '../../compartilhado/aplicacao/enviador-email.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  PUBLICADOR_TEMPO_REAL,
  type PublicadorTempoReal,
} from '../../compartilhado/aplicacao/tempo-real.porta';
import { PrismaServico } from '../../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../../compartilhado/infraestrutura/redis/redis.modulo';
import { VERIFICADOR_ROBO } from '../identidade/aplicacao/portas/verificador-robo.porta';
import { CriarNotificacaoCasoDeUso } from '../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import { LimparNotificacoesAntigasCasoDeUso } from '../notificacoes/aplicacao/casos-de-uso/limpar-notificacoes-antigas.caso-de-uso';
import { OPCOES_NOTIFICACOES } from '../notificacoes/aplicacao/opcoes-notificacoes';

const UM_DIA_MS = 86_400_000;

interface Conta {
  agente: Agente;
  usuarioId: string;
  /** Organização criada no cadastro (a pessoa é Admin nela). */
  organizacaoId: string;
  /** Valor do cookie de sessão mais recente (para o cliente SSE). */
  cookie: string;
}

function texto(valor: unknown): string {
  if (typeof valor !== 'string') throw new Error('esperava texto');
  return valor;
}

describe('organizações, equipe, convites, notificações e SSE (integração, spec 003)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;
  let baseUrl: string;
  const emails = new EnviadorEmailFalso();

  beforeAll(async () => {
    app = await criarAplicacao(
      [],
      [
        { provide: VERIFICADOR_ROBO, useValue: new RoboFalso() },
        { provide: ENVIADOR_EMAIL, useValue: emails },
        // RF29: batimento de 1 s no teste.
        { provide: OPCOES_NOTIFICACOES, useValue: { sseBatimentoSegundos: 1, retencaoDias: 90 } },
      ],
    );
    await app.listen(0, '127.0.0.1');
    baseUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await redis.flushdb();
    emails.mensagens.length = 0;
  });

  afterAll(async () => {
    await app.close();
  });

  /** Cadastro pela API, confirmação do e-mail e organização inicial (fluxo da 002). */
  async function criarConta(email: string, nome = 'Pessoa Teste'): Promise<Conta> {
    await liberarLimiteIp(redis);
    const agente = navegador(app);
    const cadastro = await cadastrar(agente, { email, nome });
    expect(cadastro.status).toBe(201);
    const [mensagem] = await emails.esperar(email, 'confirmacao_email');
    const confirmacao = await agente
      .post('/v1/autenticacao/email/confirmar')
      .send({ token: tokenDoEmail(mensagem) });
    expect(confirmacao.status).toBe(200);
    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email } });
    const membro = await prisma.membro.findFirstOrThrow({ where: { usuarioId: usuario.id } });
    return {
      agente,
      usuarioId: usuario.id,
      organizacaoId: membro.organizacaoId,
      cookie: texto(cookieDe(cadastro, COOKIE_SESSAO)?.valor),
    };
  }

  /** Ativa a 2FA pela API: a sessão nova fica com o segundo fator verificado. */
  async function ativarDoisFatores(conta: Conta): Promise<void> {
    const configuracao = await conta.agente.post('/v1/conta/dois-fatores/configuracao');
    expect(configuracao.status).toBe(200);
    const segredo = texto(corpo(configuracao)['segredoBase32']);
    const ativacao = await conta.agente
      .post('/v1/conta/dois-fatores/ativar')
      .send({ codigo: codigoTotp(segredo, passoAtual()) });
    expect(ativacao.status).toBe(200);
    conta.cookie = texto(cookieDe(ativacao, COOKIE_SESSAO)?.valor);
  }

  /** Membro gravado direto no banco e organização ativa trocada pela API. */
  async function entrarNaEquipe(
    conta: Conta,
    organizacaoId: string,
    perfil: 'ADMIN' | 'OPERADOR' | 'FINANCEIRO',
  ): Promise<string> {
    const agora = new Date();
    const membro = await prisma.membro.create({
      data: {
        id: randomUUID(),
        organizacaoId,
        usuarioId: conta.usuarioId,
        perfil,
        status: 'ATIVO',
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    const troca = await conta.agente.put('/v1/sessao/organizacao-ativa').send({ organizacaoId });
    expect(troca.status).toBe(200);
    return membro.id;
  }

  /** Admin com 2FA, Operador e Financeiro na organização do Admin. */
  async function montarEquipe() {
    const admin = await criarConta('admin@exemplo.com', 'Admin Teste');
    await ativarDoisFatores(admin);
    const operador = await criarConta('operador@exemplo.com', 'Operador Teste');
    const operadorMembroId = await entrarNaEquipe(operador, admin.organizacaoId, 'OPERADOR');
    const financeiro = await criarConta('financeiro@exemplo.com', 'Financeiro Teste');
    await entrarNaEquipe(financeiro, admin.organizacaoId, 'FINANCEIRO');
    return { admin, operador, operadorMembroId, financeiro };
  }

  async function criarConvite(admin: Conta, email: string, perfil = 'OPERADOR') {
    const resposta = await admin.agente.post('/v1/convites').send({ email, perfil });
    expect(resposta.status).toBe(201);
    const [mensagem] = await emails.esperar(email, 'convite');
    return { id: texto(corpo(resposta)['id']), token: tokenDoEmail(mensagem) };
  }

  it('RF02, RF05, RF06: permissões, 2FA obrigatória e SessaoAtual por perfil', async () => {
    const admin = await criarConta('admin@exemplo.com');
    const semDoisFatores = await admin.agente
      .post('/v1/convites')
      .send({ email: 'novo@exemplo.com', perfil: 'OPERADOR' });
    expect(semDoisFatores.status).toBe(403);
    expect(corpo(semDoisFatores)).toMatchObject({ codigo: 'ACESSO_SEGUNDO_FATOR_OBRIGATORIO' });
    const sessaoSem = corpo(await admin.agente.get('/v1/sessao'));
    expect(sessaoSem['organizacaoAtiva']).toMatchObject({ exigeSegundoFator: true });
    expect(JSON.stringify(sessaoSem)).not.toContain('equipe:gerenciar');

    await ativarDoisFatores(admin);
    const sessaoCom = corpo(await admin.agente.get('/v1/sessao'));
    expect(sessaoCom['organizacaoAtiva']).toMatchObject({ exigeSegundoFator: false });
    expect(JSON.stringify(sessaoCom)).toContain('equipe:gerenciar');

    const operador = await criarConta('operador@exemplo.com');
    await entrarNaEquipe(operador, admin.organizacaoId, 'OPERADOR');
    const negado = await operador.agente.get('/v1/membros');
    expect(negado.status).toBe(403);
    expect(corpo(negado)).toMatchObject({ codigo: 'ACESSO_NEGADO' });

    const financeiro = await criarConta('financeiro@exemplo.com');
    await entrarNaEquipe(financeiro, admin.organizacaoId, 'FINANCEIRO');
    const permissoes = JSON.stringify(corpo(await financeiro.agente.get('/v1/sessao')));
    expect(permissoes).toContain('carteira:recarregar');
    expect(permissoes).not.toContain('pedidos:criar');
  });

  it('RF03, RF07: organização bloqueada recusa e troca para organização alheia dá 404', async () => {
    const { admin, operador } = await montarEquipe();
    const alheia = await operador.agente
      .put('/v1/sessao/organizacao-ativa')
      .send({ organizacaoId: randomUUID() });
    expect(alheia.status).toBe(404);
    expect(corpo(alheia)).toMatchObject({ codigo: 'ORGANIZACAO_NAO_ENCONTRADA' });
    const membro = await prisma.membro.findFirstOrThrow({
      where: { usuarioId: operador.usuarioId, organizacaoId: admin.organizacaoId },
    });
    expect(membro.ultimoAcessoEm).not.toBeNull();

    await prisma.organizacao.update({
      where: { id: admin.organizacaoId },
      data: { status: 'BLOQUEADA' },
    });
    const bloqueada = await operador.agente.get('/v1/organizacao');
    expect(bloqueada.status).toBe(403);
    expect(corpo(bloqueada)).toMatchObject({ codigo: 'ORGANIZACAO_BLOQUEADA' });
  });

  it('RF08, RF09: edita só o telefone e lista os membros paginados com "voce"', async () => {
    const { admin } = await montarEquipe();
    const edicao = await admin.agente.patch('/v1/organizacao').send({ telefone: '+5511988887777' });
    expect(edicao.status).toBe(200);
    expect(corpo(edicao)).toMatchObject({ telefone: '+5511988887777' });
    const auditoria = await prisma.auditoria.findFirstOrThrow({
      where: { acao: 'organizacao.editada' },
    });
    expect(auditoria.dados).toMatchObject({ campos: ['telefone'] });

    const invalido = await admin.agente
      .patch('/v1/organizacao')
      .send({ documento: '11.444.777/0001-62' });
    expect(invalido.status).toBe(400);
    expect(JSON.stringify(corpo(invalido))).toContain('documento');

    const pagina = corpo(await admin.agente.get('/v1/membros?tamanho=2'));
    expect(pagina['total']).toBe(3);
    const itens = pagina['itens'];
    if (!Array.isArray(itens)) throw new Error('esperava itens');
    expect(itens).toHaveLength(2);
  });

  it('RF11, RF12, RF13: desativar encerra as sessões; reativar ativo dá 409; remover libera o e-mail', async () => {
    const { admin, operador, operadorMembroId } = await montarEquipe();
    const desativado = await admin.agente.post(`/v1/membros/${operadorMembroId}/desativar`);
    expect(desativado.status).toBe(200);
    expect((await operador.agente.get('/v1/sessao')).status).toBe(401);

    expect((await admin.agente.post(`/v1/membros/${operadorMembroId}/reativar`)).status).toBe(200);
    const repetido = await admin.agente.post(`/v1/membros/${operadorMembroId}/reativar`);
    expect(repetido.status).toBe(409);
    expect(corpo(repetido)).toMatchObject({ codigo: 'ORGANIZACAO_MEMBRO_JA_ATIVO' });

    expect((await admin.agente.delete(`/v1/membros/${operadorMembroId}`)).status).toBe(204);
    expect(await prisma.membro.findUnique({ where: { id: operadorMembroId } })).toBeNull();
    await criarConvite(admin, 'operador@exemplo.com');
  });

  it('RF14: dois Admins rebaixando um ao outro ao mesmo tempo: uma 200 e uma 422', async () => {
    const { admin } = await montarEquipe();
    const segundo = await criarConta('admin2@exemplo.com');
    await ativarDoisFatores(segundo);
    const segundoMembroId = await entrarNaEquipe(segundo, admin.organizacaoId, 'ADMIN');
    const primeiroMembro = await prisma.membro.findFirstOrThrow({
      where: { usuarioId: admin.usuarioId, organizacaoId: admin.organizacaoId },
    });

    const respostas = await Promise.all([
      admin.agente.patch(`/v1/membros/${segundoMembroId}`).send({ perfil: 'OPERADOR' }),
      segundo.agente.patch(`/v1/membros/${primeiroMembro.id}`).send({ perfil: 'OPERADOR' }),
    ]);
    expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 422]);
  });

  it('RF16, RF17, RF18, RF21, RF22: convite do e-mail à aceitação', async () => {
    const { admin } = await montarEquipe();
    const convite = await criarConvite(admin, 'novo@exemplo.com');
    const gravado = await prisma.convite.findUniqueOrThrow({ where: { id: convite.id } });
    expect(gravado.tokenHash).toBe(sha256(convite.token));
    const jobs = await filaEmail(app).getJobs(['completed', 'waiting', 'active', 'delayed']);
    const job = jobs.find((item) => item.id === `email-CONVITE-${convite.id}-1`);
    expect(job).toBeDefined();
    expect(JSON.stringify(job?.data)).not.toContain(convite.token);

    const repetido = await admin.agente
      .post('/v1/convites')
      .send({ email: 'novo@exemplo.com', perfil: 'OPERADOR' });
    expect(corpo(repetido)).toMatchObject({ codigo: 'ORGANIZACAO_CONVITE_PENDENTE_EXISTENTE' });

    // RF18: reenviar cedo demais dá 429; depois do intervalo, o token antigo deixa de valer.
    const cedo = await admin.agente.post(`/v1/convites/${convite.id}/reenviar`);
    expect(cedo.status).toBe(429);
    await prisma.convite.update({
      where: { id: convite.id },
      data: { ultimoEnvioEm: new Date(Date.now() - 120_000) },
    });
    expect((await admin.agente.post(`/v1/convites/${convite.id}/reenviar`)).status).toBe(200);
    const [, segundoEmail] = await emails.esperar('novo@exemplo.com', 'convite', 2);
    const tokenNovo = tokenDoEmail(segundoEmail);

    await liberarLimiteIp(redis);
    const visitante = navegador(app);
    const antigo = await visitante.post('/v1/convites/consultar').send({ token: convite.token });
    expect(antigo.status).toBe(400);
    expect(corpo(antigo)).toMatchObject({ codigo: 'ORGANIZACAO_CONVITE_INVALIDO' });
    const consulta = await visitante.post('/v1/convites/consultar').send({ token: tokenNovo });
    expect(consulta.status).toBe(200);
    expect(corpo(consulta)).toMatchObject({ contaExistente: false, perfil: 'OPERADOR' });

    // RF22: outro e-mail não aceita; o mesmo e-mail vira membro e troca a organização ativa.
    const outro = await criarConta('outro@exemplo.com');
    const divergente = await outro.agente.post('/v1/convites/aceitar').send({ token: tokenNovo });
    expect(divergente.status).toBe(403);
    expect(corpo(divergente)).toMatchObject({ codigo: 'ORGANIZACAO_CONVITE_EMAIL_DIVERGENTE' });

    const novo = await criarConta('novo@exemplo.com');
    const aceite = await novo.agente.post('/v1/convites/aceitar').send({ token: tokenNovo });
    expect(aceite.status).toBe(200);
    expect(corpo(aceite)['organizacaoAtiva']).toMatchObject({
      id: admin.organizacaoId,
      perfil: 'OPERADOR',
    });
    expect(await prisma.convite.findUniqueOrThrow({ where: { id: convite.id } })).toMatchObject({
      status: 'ACEITO',
      aceitoPorUsuarioId: novo.usuarioId,
    });

    const cancelarAceito = await admin.agente.post(`/v1/convites/${convite.id}/cancelar`);
    expect(corpo(cancelarAceito)).toMatchObject({ codigo: 'ORGANIZACAO_CONVITE_NAO_PENDENTE' });
  });

  it('RF23: cadastro com tokenConvite do mesmo e-mail entra confirmado e na organização', async () => {
    const { admin } = await montarEquipe();
    const convite = await criarConvite(admin, 'convidada@exemplo.com', 'FINANCEIRO');
    await liberarLimiteIp(redis);
    const cadastro = await navegador(app).post('/v1/autenticacao/cadastro').send({
      nome: 'Convidada Teste',
      email: 'convidada@exemplo.com',
      senha: 'senha-de-teste-integracao-42',
      documento: '529.982.247-25',
      tokenTurnstile: 'cadastro',
      tokenConvite: convite.token,
    });
    expect(cadastro.status).toBe(201);
    expect(corpo(cadastro)).toMatchObject({
      usuario: { emailConfirmado: true },
      organizacaoAtiva: { id: admin.organizacaoId, perfil: 'FINANCEIRO' },
    });
    const organizacoes = corpo(cadastro)['organizacoes'];
    expect(Array.isArray(organizacoes) ? organizacoes.length : 0).toBe(2);
  });

  it('RF24 a RF27: cria por permissão sem duplicar, lista, marca e limpa', async () => {
    const { admin, operador, financeiro } = await montarEquipe();
    const criar = app.get(CriarNotificacaoCasoDeUso);
    const entrada = {
      organizacaoId: admin.organizacaoId,
      tipo: 'carteira.recarga_confirmada',
      titulo: 'Recarga confirmada',
      mensagem: 'A recarga caiu na carteira.',
      link: '/carteira',
      referencia: { tipo: 'recarga', id: 'r1' },
      destinatarios: { permissao: 'carteira:recarregar' as const },
    };
    expect(await criar.executar(entrada)).toEqual({ criadas: 2 });
    expect(await criar.executar(entrada)).toEqual({ criadas: 0 });

    const transacao = app.get<GerenciadorTransacao>(GERENCIADOR_TRANSACAO);
    await expect(
      transacao.emTransacao(async () => {
        await criar.executar({ ...entrada, referencia: { tipo: 'recarga', id: 'r2' } });
        throw new Error('reverte');
      }),
    ).rejects.toThrow('reverte');
    expect(await prisma.notificacao.count()).toBe(2);
    expect(await prisma.notificacao.count({ where: { usuarioId: operador.usuarioId } })).toBe(0);

    const lista = corpo(await financeiro.agente.get('/v1/notificacoes'));
    expect(lista).toMatchObject({ total: 1, totalNaoLidas: 1 });
    const daAdmin = await prisma.notificacao.findFirstOrThrow({
      where: { usuarioId: admin.usuarioId },
    });
    const alheia = await financeiro.agente.post(`/v1/notificacoes/${daAdmin.id}/lida`);
    expect(alheia.status).toBe(404);
    expect(corpo(alheia)).toMatchObject({ codigo: 'NOTIFICACAO_NAO_ENCONTRADA' });
    expect((await financeiro.agente.post('/v1/notificacoes/marcar-todas-lidas')).status).toBe(204);
    expect(corpo(await financeiro.agente.get('/v1/notificacoes'))).toMatchObject({
      totalNaoLidas: 0,
    });

    // RF27: 91 dias some, 89 fica.
    await prisma.notificacao.update({
      where: { id: daAdmin.id },
      data: { criadoEm: new Date(Date.now() - 91 * UM_DIA_MS) },
    });
    await prisma.notificacao.updateMany({
      where: { usuarioId: financeiro.usuarioId },
      data: { criadoEm: new Date(Date.now() - 89 * UM_DIA_MS) },
    });
    expect(await app.get(LimparNotificacoesAntigasCasoDeUso).executar()).toEqual({ apagadas: 1 });
    expect(await prisma.notificacao.count()).toBe(1);
  });

  it('RF29, RF30, RF31: SSE entrega eventos do usuário, manda ping e encerra quem foi desativado', async () => {
    const { admin, operador, operadorMembroId } = await montarEquipe();
    const sseAdmin = new ClienteSse();
    const sseOperador = new ClienteSse();
    await sseAdmin.abrir(`${baseUrl}/v1/eventos`, `${COOKIE_SESSAO}=${admin.cookie}`);
    await sseOperador.abrir(`${baseUrl}/v1/eventos`, `${COOKIE_SESSAO}=${operador.cookie}`);
    expect(sseAdmin.status).toBe(200);
    expect(sseOperador.status).toBe(200);

    try {
      const hub = app.get<PublicadorTempoReal>(PUBLICADOR_TEMPO_REAL);
      await hub.publicar(admin.organizacaoId, { tipo: 'pedido.atualizado', dados: { id: 'p1' } });
      await hub.publicar(admin.organizacaoId, {
        tipo: 'notificacao.criada',
        dados: { id: 'n1', usuarioId: admin.usuarioId },
      });
      await sseAdmin.esperar(
        () => sseAdmin.tipos().includes('notificacao.criada') && sseAdmin.tipos().includes('ping'),
      );
      await sseOperador.esperar(() => sseOperador.tipos().includes('pedido.atualizado'));
      expect(sseOperador.tipos()).not.toContain('notificacao.criada');

      const desativado = await admin.agente.post(`/v1/membros/${operadorMembroId}/desativar`);
      expect(desativado.status).toBe(200);
      await sseOperador.esperar(() => sseOperador.fechado);
      expect(sseOperador.tipos()).toContain('sessao.encerrada');
    } finally {
      sseAdmin.fechar();
      sseOperador.fechar();
    }
  });

  it('RF02: membro desativado com sessão em outra organização não usa a antiga', async () => {
    const { admin, operador, operadorMembroId } = await montarEquipe();
    // O Operador volta para a própria organização; desativado na do Admin, não troca mais.
    const propria = await operador.agente
      .put('/v1/sessao/organizacao-ativa')
      .send({ organizacaoId: operador.organizacaoId });
    expect(propria.status).toBe(200);
    expect((await admin.agente.post(`/v1/membros/${operadorMembroId}/desativar`)).status).toBe(200);
    await liberarLimiteIp(redis);
    const novoLogin = navegador(app);
    expect((await entrar(novoLogin, 'operador@exemplo.com')).status).toBe(200);
    const troca = await novoLogin
      .put('/v1/sessao/organizacao-ativa')
      .send({ organizacaoId: admin.organizacaoId });
    expect(troca.status).toBe(404);
  });
});
