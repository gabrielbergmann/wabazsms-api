import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { EnviadorEmailFalso, tokenDoEmail } from '../../../../test/falsos/enviador-email';
import {
  ServidorTurnstileFalso,
  TURNSTILE_PENDURAR,
  TURNSTILE_RECUSAR,
} from '../../../../test/falsos/servidor-turnstile';
import { capturarLogs } from '../../../../test/integracao/capturar-logs';
import { criarAplicacao } from '../../../../test/integracao/criar-aplicacao';
import {
  cadastrar,
  COOKIE_SESSAO,
  CPF_TESTE,
  cookieDe,
  corpo,
  entrar,
  filaEmail,
  liberarLimiteIp,
  navegador,
  SENHA_TESTE,
  sha256,
} from '../../../../test/integracao/identidade';
import { limparBanco } from '../../../../test/integracao/limpar-banco';
import { ENVIADOR_EMAIL } from '../../../compartilhado/aplicacao/enviador-email.porta';
import {
  ApenasSessao,
  ExigeContaVerificada,
} from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../../../compartilhado/infraestrutura/redis/redis.modulo';
import {
  type DadosOrganizacaoInicial,
  ORGANIZACAO_INICIAL,
  type OrganizacaoInicialPorta,
} from '../aplicacao/portas/organizacao-inicial.porta';
import { PROVEDOR_OIDC } from '../aplicacao/portas/provedor-oidc.porta';
import { VERIFICADOR_ROBO } from '../aplicacao/portas/verificador-robo.porta';
import { OrganizacoesAdaptador } from '../infraestrutura/adaptadores/organizacoes.adaptador';
import { ProvedorOidcGoogle } from '../infraestrutura/adaptadores/provedor-oidc-google';
import { VerificadorRoboTurnstile } from '../infraestrutura/adaptadores/verificador-robo-turnstile';

@Controller('teste-acesso')
class ControladorTesteAcesso {
  @Get('verificada')
  @ApenasSessao()
  @ExigeContaVerificada()
  verificada() {
    return { ok: true };
  }

  /** Sem decorator de acesso: a guarda de sessão recusa (falha fechada). */
  @Get('sem-politica')
  semPolitica() {
    return { ok: true };
  }
}

/** Delega à porta real e, ligada, lança: simula falha na criação da organização (RF08). */
class OrganizacaoInicialAlternavel implements OrganizacaoInicialPorta {
  real: OrganizacaoInicialPorta | null = null;
  falhar = false;

  criar(dados: DadosOrganizacaoInicial): Promise<{ organizacaoId: string }> {
    if (this.falhar || this.real === null) {
      return Promise.reject(new Error('falha simulada na criação da organização'));
    }
    return this.real.criar(dados);
  }
}

describe('cadastro, login e senha (integração)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;
  let fila: Queue;
  const emails = new EnviadorEmailFalso();
  const turnstile = new ServidorTurnstileFalso();
  const organizacaoInicial = new OrganizacaoInicialAlternavel();
  const logs = capturarLogs();
  /** Segredos que nenhuma linha de log pode conter (RNF03, RNF06). */
  const segredos = new Set<string>([SENHA_TESTE, CPF_TESTE, '52998224725']);

  beforeAll(async () => {
    const siteverifyUrl = await turnstile.iniciar();
    app = await criarAplicacao(
      [ControladorTesteAcesso],
      [
        {
          provide: VERIFICADOR_ROBO,
          useValue: new VerificadorRoboTurnstile(
            {
              secret: 'segredo-turnstile-teste',
              siteverifyUrl,
              verificarHostname: true,
              hostnamesPermitidos: ['localhost'],
              tempoLimiteMs: 300,
            },
            { warn: () => undefined },
          ),
        },
        { provide: PROVEDOR_OIDC, useValue: new ProvedorOidcGoogle(null) },
        { provide: ENVIADOR_EMAIL, useValue: emails },
        { provide: ORGANIZACAO_INICIAL, useValue: organizacaoInicial },
        logs.substituicao,
      ],
    );
    organizacaoInicial.real = app.get(OrganizacoesAdaptador);
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
    fila = filaEmail(app);
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await redis.flushdb();
    emails.mensagens.length = 0;
    organizacaoInicial.falhar = false;
  });

  afterAll(async () => {
    await app.close();
    await turnstile.encerrar();
  });

  async function tokenDeConfirmacao(email: string, quantidade = 1): Promise<string> {
    const mensagens = await emails.esperar(email, 'confirmacao_email', quantidade);
    const token = tokenDoEmail(mensagens[quantidade - 1]);
    segredos.add(token);
    return token;
  }

  it('RF01, RF05, RF07, RF08, RF11: cadastro, confirmação e organização inicial', async () => {
    const maria = navegador(app);
    const cadastro = await cadastrar(maria, { email: 'Maria@Exemplo.com' });
    expect(cadastro.status).toBe(201);
    const cookie = cookieDe(cadastro, COOKIE_SESSAO);
    expect(cookie?.atributos).toMatch(/HttpOnly/i);
    expect(cookie?.atributos).toMatch(/SameSite=Lax/i);
    segredos.add(cookie?.valor ?? '');
    expect(corpo(cadastro)).toMatchObject({
      usuario: { email: 'maria@exemplo.com', emailConfirmado: false, cadastroCompleto: false },
      organizacoes: [],
      organizacaoAtiva: null,
    });

    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'maria@exemplo.com' },
    });
    expect(usuario.senhaHash).toMatch(/^\$argon2id\$v=19\$/);
    expect(usuario.documentoNumero).toBe('52998224725');
    expect(usuario.documentoTipo).toBe('CPF');

    // O job leva o link cifrado: o token nunca fica em texto no Redis (RF01).
    const token = await tokenDeConfirmacao('maria@exemplo.com');
    const jobs = await fila.getJobs(['completed', 'waiting', 'active', 'delayed']);
    const job = jobs.find((item) => item.name === 'CONFIRMACAO_EMAIL');
    expect(job).toBeDefined();
    expect(JSON.stringify(job?.data)).not.toContain(token);

    // RF11: e-mail não confirmado não passa em rota de conta verificada.
    const bloqueada = await maria.get('/v1/teste-acesso/verificada');
    expect(bloqueada.status).toBe(403);
    expect(corpo(bloqueada)).toMatchObject({ codigo: 'IDENTIDADE_EMAIL_NAO_CONFIRMADO' });

    // RF05: o e-mail é único sem diferenciar maiúsculas.
    const repetido = await cadastrar(navegador(app), { email: 'maria@exemplo.com' });
    expect(repetido.status).toBe(409);
    expect(corpo(repetido)).toMatchObject({ codigo: 'IDENTIDADE_EMAIL_JA_CADASTRADO' });

    const confirmado = await maria.post('/v1/autenticacao/email/confirmar').send({ token });
    expect(confirmado.status).toBe(200);
    expect(corpo(confirmado)).toEqual({ emailConfirmado: true, cadastroCompleto: true });
    const depois = await prisma.usuario.findUniqueOrThrow({ where: { id: usuario.id } });
    expect(depois.emailConfirmadoEm).not.toBeNull();
    const membros = await prisma.membro.findMany({ where: { usuarioId: usuario.id } });
    expect(membros).toHaveLength(1);
    expect(membros[0]).toMatchObject({ perfil: 'ADMIN', status: 'ATIVO' });
    expect(await prisma.organizacao.count()).toBe(1);

    const repetida = await maria.post('/v1/autenticacao/email/confirmar').send({ token });
    expect(repetida.status).toBe(400);
    expect(corpo(repetida)).toMatchObject({ codigo: 'IDENTIDADE_TOKEN_INVALIDO' });
    expect(await prisma.organizacao.count()).toBe(1);

    expect((await maria.get('/v1/teste-acesso/verificada')).status).toBe(200);
    const sessao = await maria.get('/v1/sessao');
    expect(corpo(sessao)).toMatchObject({
      usuario: { emailConfirmado: true },
      organizacaoAtiva: { id: membros[0]?.organizacaoId, perfil: 'ADMIN' },
    });
  });

  it('RF08: se a organização falhar, o e-mail não fica confirmado (rollback)', async () => {
    const ana = navegador(app);
    await cadastrar(ana, { email: 'ana@exemplo.com' });
    const token = await tokenDeConfirmacao('ana@exemplo.com');
    organizacaoInicial.falhar = true;

    const resposta = await ana.post('/v1/autenticacao/email/confirmar').send({ token });
    expect(resposta.status).toBe(500);
    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'ana@exemplo.com' },
    });
    expect(usuario.emailConfirmadoEm).toBeNull();
    expect(await prisma.organizacao.count()).toBe(0);
    const tokenGuardado = await prisma.tokenVerificacao.findFirstOrThrow({
      where: { usuarioId: usuario.id },
    });
    expect(tokenGuardado.usadoEm).toBeNull();

    organizacaoInicial.falhar = false;
    const segunda = await ana.post('/v1/autenticacao/email/confirmar').send({ token });
    expect(segunda.status).toBe(200);
  });

  it('RF02, RF03: aceita CPF e CNPJ válidos e recusa os inválidos no campo documento', async () => {
    for (const documento of ['529.982.247-24', '11111111111', '123']) {
      const resposta = await cadastrar(navegador(app), { email: 'doc@exemplo.com', documento });
      expect(resposta.status).toBe(400);
      expect(corpo(resposta)).toMatchObject({ erros: [{ campo: 'documento' }] });
    }
    const cnpj = await cadastrar(navegador(app), {
      email: 'empresa@exemplo.com',
      documento: '11.444.777/0001-61',
    });
    expect(cnpj.status).toBe(201);
    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'empresa@exemplo.com' },
    });
    expect(usuario).toMatchObject({ documentoTipo: 'CNPJ', documentoNumero: '11444777000161' });
    expect(await prisma.usuario.count()).toBe(1);
  });

  it('RF04: senha curta ou igual ao e-mail volta 400 no campo senha', async () => {
    const curta = await cadastrar(navegador(app), { email: 'a@exemplo.com', senha: '12345678901' });
    expect(corpo(curta)).toMatchObject({ erros: [{ campo: 'senha' }] });
    const igual = await cadastrar(navegador(app), {
      email: 'igual.ao.email@exemplo.com',
      senha: 'igual.ao.email@exemplo.com',
    });
    expect(igual.status).toBe(400);
    expect(corpo(igual)).toMatchObject({ erros: [{ campo: 'senha' }] });
  });

  it('RF06: Turnstile recusado, com ação errada ou sem resposta: 403 e nenhum usuário', async () => {
    for (const tokenTurnstile of [TURNSTILE_RECUSAR, 'login', TURNSTILE_PENDURAR, '']) {
      const resposta = await cadastrar(navegador(app), {
        email: 'robo@exemplo.com',
        tokenTurnstile,
      });
      expect(resposta.status).toBe(403);
      expect(corpo(resposta)).toMatchObject({ codigo: 'IDENTIDADE_ROBO_NAO_CONFIRMADO' });
    }
    expect(await prisma.usuario.count()).toBe(0);
    // Cada consulta leva o mesmo secret e uma idempotency_key (guia do Turnstile).
    const ultimo = turnstile.pedidos.at(-1);
    expect(ultimo?.get('secret')).toBe('segredo-turnstile-teste');
    expect(ultimo?.get('idempotency_key')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('RF10: o 4º reenvio na hora recebe 429 e cada reenvio invalida o link anterior', async () => {
    const bia = navegador(app);
    await cadastrar(bia, { email: 'bia@exemplo.com' });
    const primeiro = await tokenDeConfirmacao('bia@exemplo.com');
    for (let reenvio = 1; reenvio <= 3; reenvio++) {
      const resposta = await bia.post('/v1/autenticacao/email/reenviar-confirmacao');
      expect(resposta.status).toBe(202);
    }
    const quarto = await bia.post('/v1/autenticacao/email/reenviar-confirmacao');
    expect(quarto.status).toBe(429);
    expect(corpo(quarto)).toMatchObject({ codigo: 'IDENTIDADE_LIMITE_REENVIO' });

    const ultimo = await tokenDeConfirmacao('bia@exemplo.com', 4);
    const antigo = await bia.post('/v1/autenticacao/email/confirmar').send({ token: primeiro });
    expect(corpo(antigo)).toMatchObject({ codigo: 'IDENTIDADE_TOKEN_INVALIDO' });
    const atual = await bia.post('/v1/autenticacao/email/confirmar').send({ token: ultimo });
    expect(atual.status).toBe(200);
  });

  it('RF12: login sem 2FA cria a sessão no Redis com TTL de inatividade', async () => {
    await cadastrar(navegador(app), { email: 'caio@exemplo.com' });
    const caio = navegador(app);
    const login = await entrar(caio, 'CAIO@exemplo.com');
    expect(login.status).toBe(200);
    expect(corpo(login)).toEqual({ resultado: 'AUTENTICADO' });
    const token = cookieDe(login, COOKIE_SESSAO)?.valor ?? '';
    segredos.add(token);

    const chave = `sessao:${sha256(token)}`;
    const ttl = await redis.ttl(chave);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(86400);
    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'caio@exemplo.com' },
    });
    expect(await redis.sismember(`usuario:${usuario.id}:sessoes`, sha256(token))).toBe(1);
    expect(usuario.ultimoLoginEm).not.toBeNull();

    const saida = await caio.post('/v1/autenticacao/sair');
    expect(saida.status).toBe(204);
    expect(await redis.exists(chave)).toBe(0);
    expect((await caio.get('/v1/sessao')).status).toBe(401);
  });

  it('RF16, RF17: mesmo corpo para senha errada e e-mail inexistente; bloqueio na 11ª', async () => {
    await cadastrar(navegador(app), { email: 'davi@exemplo.com' });
    const cliente = navegador(app);
    const errada = await entrar(cliente, 'davi@exemplo.com', 'senha-errada-qualquer');
    const inexistente = await entrar(cliente, 'ninguem@exemplo.com', 'senha-errada-qualquer');
    expect(errada.status).toBe(401);
    const semRastreio = (resposta: typeof errada) =>
      Object.fromEntries(Object.entries(corpo(resposta)).filter(([campo]) => campo !== 'rastreio'));
    expect(semRastreio(inexistente)).toEqual(semRastreio(errada));

    for (let tentativa = 2; tentativa <= 10; tentativa++) {
      if (tentativa % 5 === 0) await liberarLimiteIp(redis);
      await entrar(cliente, 'davi@exemplo.com', 'senha-errada-qualquer');
    }
    await liberarLimiteIp(redis);
    const bloqueado = await entrar(cliente, 'davi@exemplo.com');
    expect(bloqueado.status).toBe(429);
    expect(corpo(bloqueado)).toMatchObject({
      codigo: 'IDENTIDADE_LOGIN_BLOQUEADO_TEMPORARIAMENTE',
    });
    const [chave] = await redis.keys('limite:login-conta:*');
    const ttl = await redis.ttl(chave ?? '');
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(900);
  });

  it('RF18: usuário bloqueado recebe 403 mesmo com a senha certa', async () => {
    await cadastrar(navegador(app), { email: 'eva@exemplo.com' });
    await prisma.usuario.update({
      where: { email: 'eva@exemplo.com' },
      data: { status: 'BLOQUEADO' },
    });
    const resposta = await entrar(navegador(app), 'eva@exemplo.com');
    expect(resposta.status).toBe(403);
    expect(corpo(resposta)).toMatchObject({ codigo: 'IDENTIDADE_USUARIO_BLOQUEADO' });
  });

  it('RF23: sem cookie responde 401; rota sem decorator de acesso responde 403', async () => {
    const anonimo = await navegador(app).get('/v1/sessao');
    expect(anonimo.status).toBe(401);
    expect(corpo(anonimo)).toMatchObject({ codigo: 'IDENTIDADE_NAO_AUTENTICADO' });

    const fabio = navegador(app);
    await cadastrar(fabio, { email: 'fabio@exemplo.com' });
    const semPolitica = await fabio.get('/v1/teste-acesso/sem-politica');
    expect(semPolitica.status).toBe(403);
    expect(corpo(semPolitica)).toMatchObject({ codigo: 'ACESSO_ROTA_SEM_POLITICA' });

    // Cookie forjado: 401 e o navegador recebe ordem de apagar o cookie.
    const forjado = await navegador(app)
      .get('/v1/sessao')
      .set('Cookie', `${COOKIE_SESSAO}=${'a'.repeat(43)}`);
    expect(forjado.status).toBe(401);
    expect(cookieDe(forjado, COOKIE_SESSAO)?.valor).toBe('');
  });

  it('RF27: sem credenciais do Google, opções e início indicam o Google desativado', async () => {
    const opcoes = await navegador(app).get('/v1/autenticacao/opcoes');
    expect(corpo(opcoes)).toEqual({ googleHabilitado: false });
    const inicio = await navegador(app).get('/v1/autenticacao/google/inicio');
    expect(inicio.status).toBe(302);
    expect(inicio.headers['location']).toBe('http://localhost:5180/entrar?erro=GOOGLE_DESATIVADO');
  });

  it('RF36, RF37: esqueci a senha e redefinição encerram as sessões', async () => {
    const gil = navegador(app);
    await cadastrar(gil, { email: 'gil@exemplo.com' });
    const outra = navegador(app);
    await entrar(outra, 'gil@exemplo.com');

    const pedir = (email: string) =>
      navegador(app)
        .post('/v1/autenticacao/senha/esqueci')
        .send({ email, tokenTurnstile: 'redefinicao' });
    const inexistente = await pedir('ninguem@exemplo.com');
    const existente = await pedir('gil@exemplo.com');
    expect(inexistente.status).toBe(202);
    expect(existente.status).toBe(202);
    expect(corpo(existente)).toEqual(corpo(inexistente));
    const [mensagem] = await emails.esperar('gil@exemplo.com', 'redefinicao_senha');
    const token = tokenDoEmail(mensagem);
    segredos.add(token);
    const jobs = await fila.getJobs(['completed', 'waiting', 'active', 'delayed']);
    expect(jobs.filter((job) => job.name === 'REDEFINICAO_SENHA')).toHaveLength(1);

    const novaSenha = 'nova-senha-de-teste-integracao';
    segredos.add(novaSenha);
    const redefinida = await navegador(app)
      .post('/v1/autenticacao/senha/redefinir')
      .send({ token, novaSenha });
    expect(redefinida.status).toBe(204);
    expect((await gil.get('/v1/sessao')).status).toBe(401);
    expect((await outra.get('/v1/sessao')).status).toBe(401);
    expect((await entrar(navegador(app), 'gil@exemplo.com')).status).toBe(401);
    expect((await entrar(navegador(app), 'gil@exemplo.com', novaSenha)).status).toBe(200);
    await emails.esperar('gil@exemplo.com', 'senha_alterada');

    await liberarLimiteIp(redis);
    const reuso = await navegador(app)
      .post('/v1/autenticacao/senha/redefinir')
      .send({ token, novaSenha: 'mais-uma-senha-de-teste' });
    expect(corpo(reuso)).toMatchObject({ codigo: 'IDENTIDADE_TOKEN_INVALIDO' });

    // Token com 30 min e 1 s: recusado.
    await pedir('gil@exemplo.com');
    const [, segunda] = await emails.esperar('gil@exemplo.com', 'redefinicao_senha', 2);
    const vencido = tokenDoEmail(segunda);
    segredos.add(vencido);
    await prisma.tokenVerificacao.updateMany({
      where: { hash: sha256(vencido) },
      data: { expiraEm: new Date(Date.now() - 1000) },
    });
    const recusado = await navegador(app)
      .post('/v1/autenticacao/senha/redefinir')
      .send({ token: vencido, novaSenha: 'mais-uma-senha-de-teste' });
    expect(corpo(recusado)).toMatchObject({ codigo: 'IDENTIDADE_TOKEN_INVALIDO' });
  });

  it('RNF04: o 11º login do mesmo IP no minuto recebe 429', async () => {
    const cliente = navegador(app);
    for (let tentativa = 1; tentativa <= 10; tentativa++) {
      const resposta = await entrar(cliente, `ip${String(tentativa)}@exemplo.com`, 'x');
      expect(resposta.status).toBe(401);
    }
    const decima = await entrar(cliente, 'ip11@exemplo.com', 'x');
    expect(decima.status).toBe(429);
    expect(corpo(decima)).toMatchObject({ codigo: 'LIMITE_REQUISICOES_EXCEDIDO' });
  });

  it('RNF03, RNF06: nenhuma linha de log tem senha, token, cookie ou documento', () => {
    expect(logs.linhas.length).toBeGreaterThan(0);
    const texto = logs.linhas.join('');
    for (const segredo of segredos) {
      if (segredo === '') continue;
      expect(texto).not.toContain(segredo);
    }
  });
});
