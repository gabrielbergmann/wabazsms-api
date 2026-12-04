import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Redis } from 'ioredis';
import { EnviadorEmailFalso, tokenDoEmail } from '../../../../test/falsos/enviador-email';
import { ServidorOidcFalso } from '../../../../test/falsos/servidor-oidc';
import { ServidorTurnstileFalso } from '../../../../test/falsos/servidor-turnstile';
import { capturarLogs } from '../../../../test/integracao/capturar-logs';
import { criarAplicacao } from '../../../../test/integracao/criar-aplicacao';
import {
  type Agente,
  APP_URL,
  cadastrar,
  COOKIE_DESAFIO,
  COOKIE_SESSAO,
  CPF_TESTE,
  codigoTotp,
  cookieDe,
  corpo,
  entrar,
  liberarLimiteIp,
  navegador,
  passoAtual,
  SENHA_TESTE,
  sha256,
} from '../../../../test/integracao/identidade';
import { limparBanco } from '../../../../test/integracao/limpar-banco';
import { ENVIADOR_EMAIL } from '../../../compartilhado/aplicacao/enviador-email.porta';
import { PrismaServico } from '../../../compartilhado/infraestrutura/prisma/prisma.servico';
import { REDIS } from '../../../compartilhado/infraestrutura/redis/redis.modulo';
import { EncerrarSessoesDoUsuarioCasoDeUso } from '../aplicacao/casos-de-uso/encerrar-sessoes-do-usuario.caso-de-uso';
import { PROVEDOR_OIDC } from '../aplicacao/portas/provedor-oidc.porta';
import { VERIFICADOR_ROBO } from '../aplicacao/portas/verificador-robo.porta';
import { ProvedorOidcGoogle } from '../infraestrutura/adaptadores/provedor-oidc-google';
import { VerificadorRoboTurnstile } from '../infraestrutura/adaptadores/verificador-robo-turnstile';

const FORMATO_CODIGO_RECUPERACAO = /^[A-Z2-7]{5}-[A-Z2-7]{5}$/;
const COOKIE_TENTATIVA = 'wabazsms_oauth_tentativa';

function texto(valor: unknown): string {
  if (typeof valor !== 'string') throw new Error('esperava texto');
  return valor;
}

/** `sessao.id` do contrato `SessaoAtual`. */
function idDaSessao(valor: Record<string, unknown>): string {
  const sessao = valor['sessao'];
  if (typeof sessao !== 'object' || sessao === null || !('id' in sessao)) {
    throw new Error('esperava sessao.id');
  }
  return texto(sessao.id);
}

function listaDeTextos(valor: unknown): string[] {
  if (!Array.isArray(valor)) throw new Error('esperava lista');
  return valor.map(texto);
}

describe('2FA, sessões e Google (integração)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaServico;
  let redis: Redis;
  const emails = new EnviadorEmailFalso();
  const turnstile = new ServidorTurnstileFalso();
  const oidc = new ServidorOidcFalso();
  const logs = capturarLogs();
  const segredos = new Set<string>([SENHA_TESTE, CPF_TESTE, '52998224725']);

  beforeAll(async () => {
    const [siteverifyUrl, emissorUrl] = await Promise.all([turnstile.iniciar(), oidc.iniciar()]);
    app = await criarAplicacao(
      [],
      [
        {
          provide: VERIFICADOR_ROBO,
          useValue: new VerificadorRoboTurnstile(
            {
              secret: 'segredo-turnstile-teste',
              siteverifyUrl,
              verificarHostname: true,
              hostnamesPermitidos: ['localhost'],
            },
            { warn: () => undefined },
          ),
        },
        {
          provide: PROVEDOR_OIDC,
          useValue: new ProvedorOidcGoogle({
            emissorUrl,
            clientId: oidc.clientId,
            clientSecret: oidc.clientSecret,
            redirectUri: 'http://localhost:3333/v1/autenticacao/google/retorno',
            permitirHttp: true,
          }),
        },
        { provide: ENVIADOR_EMAIL, useValue: emails },
        logs.substituicao,
      ],
    );
    prisma = app.get(PrismaServico);
    redis = app.get<Redis>(REDIS);
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await redis.flushdb();
    emails.mensagens.length = 0;
    oidc.audienciaForcada = null;
    oidc.nonceForcado = null;
    oidc.corromperAssinatura = false;
  });

  afterAll(async () => {
    await app.close();
    await Promise.all([turnstile.encerrar(), oidc.encerrar()]);
  });

  async function usuarioId(email: string): Promise<string> {
    return (await prisma.usuario.findUniqueOrThrow({ where: { email } })).id;
  }

  /** Configura e ativa a 2FA pela API; devolve o segredo, os códigos e o passo usado. */
  async function ativarDoisFatores(agente: Agente) {
    const configuracao = await agente.post('/v1/conta/dois-fatores/configuracao');
    expect(configuracao.status).toBe(200);
    const segredo = texto(corpo(configuracao)['segredoBase32']);
    segredos.add(segredo);
    expect(texto(corpo(configuracao)['otpauthUri'])).toContain('otpauth://totp/');
    const passo = passoAtual();
    const ativacao = await agente
      .post('/v1/conta/dois-fatores/ativar')
      .send({ codigo: codigoTotp(segredo, passo) });
    expect(ativacao.status).toBe(200);
    segredos.add(cookieDe(ativacao, COOKIE_SESSAO)?.valor ?? '');
    const codigos = listaDeTextos(corpo(ativacao)['codigosRecuperacao']);
    for (const codigo of codigos) segredos.add(codigo);
    return { segredo, passo, codigos };
  }

  /** Login com senha até o desafio do segundo fator, num navegador novo. */
  async function iniciarDesafio(email: string): Promise<Agente> {
    const agente = navegador(app);
    const login = await entrar(agente, email);
    expect(corpo(login)).toEqual({ resultado: 'SEGUNDO_FATOR_EXIGIDO' });
    expect(cookieDe(login, COOKIE_SESSAO)).toBeNull();
    segredos.add(cookieDe(login, COOKIE_DESAFIO)?.valor ?? '');
    return agente;
  }

  it('RF32, RF33, RF13, RF14: ativa a 2FA, entra com TOTP e com código de recuperação', async () => {
    const hugo = navegador(app);
    await cadastrar(hugo, { email: 'hugo@exemplo.com' });
    const outra = navegador(app);
    await entrar(outra, 'hugo@exemplo.com');
    const id = await usuarioId('hugo@exemplo.com');

    const { segredo, passo, codigos } = await ativarDoisFatores(hugo);
    expect(codigos).toHaveLength(10);
    expect(new Set(codigos).size).toBe(10);
    for (const codigo of codigos) expect(codigo).toMatch(FORMATO_CODIGO_RECUPERACAO);

    // Só hashes no banco; o segredo TOTP fica cifrado.
    const guardados = await prisma.codigoRecuperacao.findMany({ where: { usuarioId: id } });
    expect(guardados).toHaveLength(10);
    const hashes = guardados.map((codigo) => codigo.hash).join(' ');
    for (const codigo of codigos) expect(hashes).not.toContain(codigo);
    const fator = await prisma.fatorDoisFatores.findUniqueOrThrow({ where: { usuarioId: id } });
    expect(fator.segredoCifrado).not.toContain(segredo);
    expect(fator.ativadoEm).not.toBeNull();

    // Ativar encerra as outras sessões; a atual foi trocada por uma nova.
    expect((await outra.get('/v1/sessao')).status).toBe(401);
    const atual = await hugo.get('/v1/sessao');
    expect(corpo(atual)).toMatchObject({ usuario: { doisFatoresAtivo: true } });
    await emails.esperar('hugo@exemplo.com', 'dois_fatores_alterado');
    expect(
      await prisma.auditoria.count({ where: { acao: 'usuario.dois_fatores_ativado', atorId: id } }),
    ).toBe(1);

    const comTotp = await iniciarDesafio('hugo@exemplo.com');
    const concluido = await comTotp
      .post('/v1/autenticacao/segundo-fator')
      .send({ codigo: codigoTotp(segredo, passo + 1n) });
    expect(concluido.status).toBe(200);
    expect(corpo(concluido)).toEqual({ resultado: 'AUTENTICADO', retorno: null });
    const token = cookieDe(concluido, COOKIE_SESSAO)?.valor ?? '';
    segredos.add(token);
    const guardada: unknown = JSON.parse((await redis.get(`sessao:${sha256(token)}`)) ?? '{}');
    expect(guardada).toMatchObject({ usuarioId: id, segundoFatorVerificado: true });

    const [primeiroCodigo = ''] = codigos;
    const comRecuperacao = await iniciarDesafio('hugo@exemplo.com');
    const recuperado = await comRecuperacao
      .post('/v1/autenticacao/segundo-fator')
      .send({ codigoRecuperacao: primeiroCodigo.toLowerCase() });
    expect(recuperado.status).toBe(200);
    const reuso = await iniciarDesafio('hugo@exemplo.com');
    const recusado = await reuso
      .post('/v1/autenticacao/segundo-fator')
      .send({ codigoRecuperacao: primeiroCodigo });
    expect(recusado.status).toBe(401);
    expect(corpo(recusado)).toMatchObject({ codigo: 'IDENTIDADE_CODIGO_2FA_INVALIDO' });
  });

  it('RF15: depois de 5 códigos errados o desafio deixa de valer, mesmo com o certo', async () => {
    const ivo = navegador(app);
    await cadastrar(ivo, { email: 'ivo@exemplo.com' });
    const { segredo, passo } = await ativarDoisFatores(ivo);
    const certo = codigoTotp(segredo, passo + 1n);
    const errado = certo === '000000' ? '111111' : '000000';

    const agente = await iniciarDesafio('ivo@exemplo.com');
    for (let erro = 1; erro <= 5; erro++) {
      const resposta = await agente.post('/v1/autenticacao/segundo-fator').send({ codigo: errado });
      expect(corpo(resposta)).toMatchObject({ codigo: 'IDENTIDADE_CODIGO_2FA_INVALIDO' });
    }
    const sexto = await agente.post('/v1/autenticacao/segundo-fator').send({ codigo: certo });
    expect(sexto.status).toBe(401);
    expect(corpo(sexto)).toMatchObject({ codigo: 'IDENTIDADE_DESAFIO_INVALIDO' });
  });

  it('RF34: novos códigos invalidam os antigos; desativar avisa por e-mail', async () => {
    const julia = navegador(app);
    await cadastrar(julia, { email: 'julia@exemplo.com' });
    const { segredo, passo, codigos: antigos } = await ativarDoisFatores(julia);

    const gerados = await julia
      .post('/v1/conta/dois-fatores/codigos-recuperacao')
      .send({ codigo: codigoTotp(segredo, passo + 1n) });
    expect(gerados.status).toBe(200);
    const novos = listaDeTextos(corpo(gerados)['codigosRecuperacao']);
    for (const codigo of novos) segredos.add(codigo);
    expect(novos).toHaveLength(10);

    const comAntigo = await julia
      .post('/v1/conta/dois-fatores/desativar')
      .send({ codigoRecuperacao: antigos[0] });
    expect(corpo(comAntigo)).toMatchObject({ codigo: 'IDENTIDADE_CODIGO_2FA_INVALIDO' });
    const desativada = await julia
      .post('/v1/conta/dois-fatores/desativar')
      .send({ codigoRecuperacao: novos[0] });
    expect(desativada.status).toBe(204);
    expect(corpo(await julia.get('/v1/sessao'))).toMatchObject({
      usuario: { doisFatoresAtivo: false },
    });
    // Ativada, códigos gerados e desativada.
    await emails.esperar('julia@exemplo.com', 'dois_fatores_alterado', 3);
    expect(await prisma.codigoRecuperacao.count()).toBe(0);
  });

  it('RF20, RF21: lista as sessões, encerra uma, as outras e recusa a de outro usuário', async () => {
    const karla = navegador(app);
    await cadastrar(karla, { email: 'karla@exemplo.com' });
    const segunda = navegador(app);
    const terceira = navegador(app);
    await entrar(segunda, 'karla@exemplo.com');
    await entrar(terceira, 'karla@exemplo.com');

    const lista = await karla.get('/v1/sessoes');
    expect(lista.status).toBe(200);
    const itens: unknown = corpo(lista)['itens'];
    if (!Array.isArray(itens)) throw new Error('esperava itens');
    expect(itens).toHaveLength(3);
    const atuais = itens.filter(
      (item: unknown) =>
        typeof item === 'object' && item !== null && 'atual' in item && item.atual === true,
    );
    expect(atuais).toHaveLength(1);

    const leo = navegador(app);
    await cadastrar(leo, { email: 'leo@exemplo.com' });
    const doLeo = idDaSessao(corpo(await leo.get('/v1/sessao')));
    const alheia = await karla.delete(`/v1/sessoes/${doLeo}`);
    expect(alheia.status).toBe(404);
    expect(corpo(alheia)).toMatchObject({ codigo: 'IDENTIDADE_SESSAO_NAO_ENCONTRADA' });

    const daTerceira = idDaSessao(corpo(await terceira.get('/v1/sessao')));
    expect((await karla.delete(`/v1/sessoes/${daTerceira}`)).status).toBe(204);
    expect((await terceira.get('/v1/sessao')).status).toBe(401);

    expect((await karla.post('/v1/sessoes/encerrar-outras')).status).toBe(204);
    expect((await segunda.get('/v1/sessao')).status).toBe(401);
    expect((await karla.get('/v1/sessao')).status).toBe(200);
    expect((await leo.get('/v1/sessao')).status).toBe(200);
  });

  it('RF22: encerrar as sessões do usuário apaga sessões e desafio pendente do Redis', async () => {
    const nina = navegador(app);
    await cadastrar(nina, { email: 'nina@exemplo.com' });
    await ativarDoisFatores(nina);
    await iniciarDesafio('nina@exemplo.com');
    const id = await usuarioId('nina@exemplo.com');
    expect(await redis.keys('login:desafio:*')).toHaveLength(1);

    const { sessoesEncerradas } = await app
      .get(EncerrarSessoesDoUsuarioCasoDeUso)
      .executar({ usuarioId: id });
    expect(sessoesEncerradas).toBe(1);
    expect(await redis.keys('sessao:*')).toHaveLength(0);
    expect(await redis.keys('login:desafio:*')).toHaveLength(0);
    expect(await redis.exists(`usuario:${id}:sessoes`, `usuario:${id}:desafios`)).toBe(0);
    expect((await nina.get('/v1/sessao')).status).toBe(401);
  });

  it('RF24, RF25: sem organização ativa, a sessão escolhe a de acesso mais recente', async () => {
    const olga = navegador(app);
    await cadastrar(olga, { email: 'olga@exemplo.com' });
    const [mensagem] = await emails.esperar('olga@exemplo.com', 'confirmacao_email');
    const token = tokenDoEmail(mensagem);
    segredos.add(token);
    await olga.post('/v1/autenticacao/email/confirmar').send({ token });
    const id = await usuarioId('olga@exemplo.com');

    const agora = new Date();
    await prisma.membro.updateMany({
      where: { usuarioId: id },
      data: { ultimoAcessoEm: new Date(agora.getTime() - 86400000) },
    });
    const segundaOrganizacao = randomUUID();
    await prisma.organizacao.create({
      data: {
        id: segundaOrganizacao,
        nome: 'Segunda Org',
        documentoTipo: 'CNPJ',
        documentoNumero: '11444777000161',
        emailContato: 'olga@exemplo.com',
        status: 'ATIVA',
        criadaPorUsuarioId: id,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });
    await prisma.membro.create({
      data: {
        id: randomUUID(),
        organizacaoId: segundaOrganizacao,
        usuarioId: id,
        perfil: 'OPERADOR',
        status: 'ATIVO',
        ultimoAcessoEm: agora,
        criadoEm: agora,
        atualizadoEm: agora,
      },
    });

    const nova = navegador(app);
    const login = await entrar(nova, 'olga@exemplo.com');
    const tokenSessao = cookieDe(login, COOKIE_SESSAO)?.valor ?? '';
    segredos.add(tokenSessao);
    const sessao = await nova.get('/v1/sessao');
    expect(sessao.status).toBe(200);
    expect(corpo(sessao)).toMatchObject({
      usuario: { email: 'olga@exemplo.com', emailConfirmado: true, cadastroCompleto: true },
      organizacaoAtiva: { id: segundaOrganizacao, nome: 'Segunda Org', perfil: 'OPERADOR' },
    });
    expect(corpo(sessao)['organizacoes']).toHaveLength(2);
    const guardada: unknown = JSON.parse(
      (await redis.get(`sessao:${sha256(tokenSessao)}`)) ?? '{}',
    );
    expect(guardada).toMatchObject({ organizacaoAtivaId: segundaOrganizacao });
  });

  describe('login com Google', () => {
    /** Início do fluxo: devolve o navegador, a URL do "Google" e o cookie da tentativa. */
    async function iniciarGoogle(retorno = '/pedidos') {
      const agente = navegador(app);
      const inicio = await agente.get(`/v1/autenticacao/google/inicio?retorno=${retorno}`);
      expect(inicio.status).toBe(302);
      const url = texto(inicio.headers['location']);
      const tentativa = cookieDe(inicio, COOKIE_TENTATIVA)?.valor ?? '';
      return { agente, url, tentativa };
    }

    it('RF26, RF28, RF31: cria a conta pelo Google e completa o cadastro com o documento', async () => {
      const { agente, url } = await iniciarGoogle();
      const parametros = new URL(url).searchParams;
      expect(url.startsWith(`${oidc.emissor}/autorizar?`)).toBe(true);
      expect(parametros.get('code_challenge_method')).toBe('S256');
      expect(parametros.get('state')).toBeTruthy();
      expect(parametros.get('nonce')).toBeTruthy();
      expect(parametros.get('client_id')).toBe(oidc.clientId);

      const query = oidc.autorizar(url, {
        sub: 'google-sub-pedro',
        email: 'Pedro@Gmail.com',
        email_verified: true,
        name: 'Pedro Google',
      });
      const retorno = await agente.get(`/v1/autenticacao/google/retorno${query}`);
      expect(retorno.status).toBe(302);
      expect(retorno.headers['location']).toBe(`${APP_URL}/completar-cadastro`);
      segredos.add(cookieDe(retorno, COOKIE_SESSAO)?.valor ?? '');

      const usuario = await prisma.usuario.findUniqueOrThrow({
        where: { email: 'pedro@gmail.com' },
      });
      expect(usuario).toMatchObject({
        senhaHash: null,
        documentoNumero: null,
        nome: 'Pedro Google',
      });
      expect(usuario.emailConfirmadoEm).not.toBeNull();
      expect(
        await prisma.identidadeExterna.count({
          where: { usuarioId: usuario.id, provedor: 'GOOGLE', sujeito: 'google-sub-pedro' },
        }),
      ).toBe(1);
      expect(corpo(await agente.get('/v1/sessao'))).toMatchObject({
        usuario: { cadastroCompleto: false, temSenha: false, googleVinculado: true },
        organizacaoAtiva: null,
      });

      const completo = await agente
        .post('/v1/conta/completar-cadastro')
        .send({ documento: CPF_TESTE });
      expect(completo.status).toBe(200);
      const sessao = corpo(await agente.get('/v1/sessao'));
      expect(sessao).toMatchObject({ usuario: { cadastroCompleto: true } });
      expect(sessao['organizacaoAtiva']).not.toBeNull();
      expect(await prisma.organizacao.count()).toBe(1);

      // Segundo login: entra pelo vínculo do `sub`, mesmo com o e-mail do Google trocado.
      const segundo = await iniciarGoogle('/carteira');
      const outraQuery = oidc.autorizar(segundo.url, {
        sub: 'google-sub-pedro',
        email: 'pedro.novo@gmail.com',
        email_verified: true,
      });
      const entrada = await segundo.agente.get(`/v1/autenticacao/google/retorno${outraQuery}`);
      expect(entrada.headers['location']).toBe(`${APP_URL}/carteira`);
      expect(await prisma.usuario.count()).toBe(1);
    });

    it('RF28: assinatura, nonce, audiência inválidos ou tentativa repetida: GOOGLE_FALHOU', async () => {
      const conta = { sub: 'sub-falha', email: 'falha@gmail.com', email_verified: true };
      const falhas: (() => void)[] = [
        () => (oidc.corromperAssinatura = true),
        () => (oidc.nonceForcado = 'outro-nonce'),
        () => (oidc.audienciaForcada = 'outro-cliente'),
      ];
      for (const [indice, falhar] of falhas.entries()) {
        if (indice > 0) await liberarLimiteIp(redis);
        oidc.corromperAssinatura = false;
        oidc.nonceForcado = null;
        oidc.audienciaForcada = null;
        falhar();
        const { agente, url } = await iniciarGoogle();
        const resposta = await agente.get(
          `/v1/autenticacao/google/retorno${oidc.autorizar(url, conta)}`,
        );
        expect(resposta.headers['location']).toBe(`${APP_URL}/entrar?erro=GOOGLE_FALHOU`);
        expect(cookieDe(resposta, COOKIE_SESSAO)).toBeNull();
      }
      oidc.audienciaForcada = null;

      // Tentativa de uso único: o mesmo cookie não serve duas vezes.
      await liberarLimiteIp(redis);
      const { agente, url, tentativa } = await iniciarGoogle();
      const query = oidc.autorizar(url, conta);
      const primeira = await agente.get(`/v1/autenticacao/google/retorno${query}`);
      expect(primeira.headers['location']).toBe(`${APP_URL}/completar-cadastro`);
      const repetida = await navegador(app)
        .get(`/v1/autenticacao/google/retorno${query}`)
        .set('Cookie', `${COOKIE_TENTATIVA}=${tentativa}`);
      expect(repetida.headers['location']).toBe(`${APP_URL}/entrar?erro=GOOGLE_FALHOU`);
      expect(cookieDe(repetida, COOKIE_SESSAO)).toBeNull();
      expect(await prisma.usuario.count()).toBe(1);
    });
  });

  it('RNF03, RNF06: nenhuma linha de log tem senha, token, cookie, segredo TOTP ou documento', () => {
    expect(logs.linhas.length).toBeGreaterThan(0);
    const tudo = logs.linhas.join('');
    for (const segredo of segredos) {
      if (segredo === '') continue;
      expect(tudo).not.toContain(segredo);
    }
  });
});
