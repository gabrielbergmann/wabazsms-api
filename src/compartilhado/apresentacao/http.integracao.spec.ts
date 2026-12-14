import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Injectable,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request } from 'express';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { criarAplicacao } from '../../../test/integracao/criar-aplicacao';
import { http } from '../../../test/integracao/http';
import { limparBanco } from '../../../test/integracao/limpar-banco';
import { ErroDominio } from '../dominio/erro-dominio';
import { PrismaServico } from '../infraestrutura/prisma/prisma.servico';
import { REDIS } from '../infraestrutura/redis/redis.modulo';
import { Publica } from './acesso/politica-acesso.decorator';
import { IdentidadeRequisicao } from './identidade-requisicao';
import { Idempotente } from './idempotencia/idempotente.decorator';
import { LimitarRequisicoes } from './limites/limitar-requisicoes.decorator';
import { COOKIE_SESSAO } from './seguranca/guarda-origem';

const APP_URL = 'http://localhost:5180';
const ORGANIZACAO = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const recargaEsquema = z.object({
  valorCentavos: z.number().int().positive(),
  falhar: z.boolean().optional(),
});

/** Faz o papel do guard de sessão da spec 002: define a organização pelo cabeçalho. */
@Injectable()
class GuardaOrganizacaoTeste implements CanActivate {
  constructor(private readonly identidade: IdentidadeRequisicao) {}

  canActivate(execucao: ExecutionContext): boolean {
    const req = execucao.switchToHttp().getRequest<Request>();
    const organizacaoId = req.get('x-teste-organizacao');
    if (organizacaoId !== undefined) this.identidade.definir(req, { organizacaoId });
    return true;
  }
}

let execucoes = 0;

@Controller('teste')
@Publica()
@UseGuards(GuardaOrganizacaoTeste)
class ControladorTeste {
  @Post('recargas')
  @Idempotente()
  criarRecarga(@Body({ schema: recargaEsquema }) corpo: z.infer<typeof recargaEsquema>) {
    execucoes++;
    if (corpo.falhar === true) {
      throw new ErroDominio({
        codigo: 'TESTE_FALHA',
        tipo: 'INTEGRACAO',
        mensagemUsuario: 'Falhou.',
      });
    }
    return { id: `recarga-${String(execucoes)}`, valorCentavos: corpo.valorCentavos };
  }

  @Post('entrar')
  @LimitarRequisicoes('autenticacao')
  entrar() {
    return { ok: true };
  }

  @Post('alterar')
  alterar() {
    return { ok: true };
  }

  @Get('quebrar')
  quebrar(): never {
    throw new Error('detalhe interno com senha=123');
  }
}

describe('HTTP da fundacao (integracao)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await criarAplicacao([ControladorTeste]);
  });

  beforeEach(async () => {
    execucoes = 0;
    await limparBanco(app.get(PrismaServico));
    await app.get<Redis>(REDIS).flushdb();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /v1/saude responde ok com cabecalhos de seguranca e X-Request-Id', async () => {
    const resposta = await http(app).get('/v1/saude').expect(200);
    const corpo: unknown = resposta.body;
    expect(corpo).toEqual({ status: 'ok', verificacoes: { banco: 'ok', redis: 'ok' } });
    expect(resposta.headers['x-request-id']).toMatch(UUID);
    expect(resposta.headers['content-security-policy']).toBe(
      "default-src 'none';frame-ancestors 'none'",
    );
    expect(resposta.headers['strict-transport-security']).toContain('max-age=31536000');
    expect(resposta.headers['x-content-type-options']).toBe('nosniff');
    expect(resposta.headers['referrer-policy']).toBe('no-referrer');
    expect(resposta.headers['x-frame-options']).toBeDefined();
    expect(resposta.headers['x-powered-by']).toBeUndefined();
  });

  it('reaproveita X-Request-Id valido e troca o invalido', async () => {
    const id = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e99';
    const valido = await http(app).get('/v1/saude').set('X-Request-Id', id);
    expect(valido.headers['x-request-id']).toBe(id);
    const invalido = await http(app).get('/v1/saude').set('X-Request-Id', 'abc');
    expect(invalido.headers['x-request-id']).toMatch(UUID);
  });

  it('serve o OpenAPI e a interface de documentacao so com a API publica (ADR-001.25)', async () => {
    const openapi = await http(app).get('/v1/openapi.json').expect(200);
    const documento = openapi.body as {
      openapi: string;
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown>; securitySchemes: Record<string, unknown> };
    };
    expect(documento.openapi).toMatch(/^3\./);
    const caminhos = Object.keys(documento.paths);
    expect(caminhos.length).toBeGreaterThan(0);
    expect(caminhos.every((caminho) => caminho.startsWith('/v1/publica'))).toBe(true);
    expect(documento.components.schemas).toHaveProperty('ProblemaDetalhado');
    expect(documento.components.schemas).toHaveProperty('EventoWebhook');
    expect(Object.keys(documento.components.securitySchemes)).toEqual(['chaveApi']);
    const docs = await http(app).get('/v1/docs').expect(200);
    expect(docs.headers['content-type']).toContain('text/html');
    expect(docs.headers['content-security-policy']).toContain("script-src 'self'");
  });

  it('responde Problem Details para rota inexistente', async () => {
    const resposta = await http(app).get('/v1/nao-existe?token=x').expect(404);
    expect(resposta.headers['content-type']).toContain('application/problem+json');
    const corpo: unknown = resposta.body;
    expect(corpo).toEqual({
      type: 'about:blank',
      title: 'Não encontrado',
      status: 404,
      detail: expect.any(String),
      instance: '/v1/nao-existe',
      codigo: 'RECURSO_NAO_ENCONTRADO',
      rastreio: resposta.headers['x-request-id'],
    });
  });

  it('responde 400 com a lista de campos na validacao, sem ecoar o valor', async () => {
    const resposta = await http(app)
      .post('/v1/teste/recargas')
      .set('x-teste-organizacao', ORGANIZACAO)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ valorCentavos: 'muito-dinheiro' })
      .expect(400);
    const corpo: unknown = resposta.body;
    expect(corpo).toMatchObject({
      codigo: 'VALIDACAO_ENTRADA_INVALIDA',
      erros: [{ campo: 'valorCentavos', mensagem: expect.any(String) }],
    });
    expect(JSON.stringify(corpo)).not.toContain('muito-dinheiro');
  });

  it('responde 400 REQUISICAO_MALFORMADA para JSON invalido', async () => {
    const resposta = await http(app)
      .post('/v1/teste/alterar')
      .set('Content-Type', 'application/json')
      .send('{"quebrado":')
      .expect(400);
    const corpo: unknown = resposta.body;
    expect(corpo).toMatchObject({ codigo: 'REQUISICAO_MALFORMADA', status: 400 });
  });

  it('esconde o detalhe de erro desconhecido (500)', async () => {
    const resposta = await http(app).get('/v1/teste/quebrar').expect(500);
    const corpo: unknown = resposta.body;
    expect(corpo).toMatchObject({ codigo: 'ERRO_INTERNO', title: 'Erro interno' });
    expect(JSON.stringify(corpo)).not.toContain('senha');
  });

  describe('idempotencia', () => {
    const recarga = (chave?: string, corpo: object = { valorCentavos: 5000 }) => {
      const requisicao = http(app)
        .post('/v1/teste/recargas')
        .set('x-teste-organizacao', ORGANIZACAO);
      if (chave !== undefined) requisicao.set('Idempotency-Key', chave);
      return requisicao.send(corpo);
    };

    it('exige Idempotency-Key UUID', async () => {
      const ausente: unknown = (await recarga().expect(400)).body;
      expect(ausente).toMatchObject({ codigo: 'IDEMPOTENCIA_CHAVE_AUSENTE' });
      const invalida: unknown = (await recarga('123').expect(400)).body;
      expect(invalida).toMatchObject({ codigo: 'IDEMPOTENCIA_CHAVE_INVALIDA' });
    });

    it('repete a resposta guardada sem executar de novo', async () => {
      const chave = crypto.randomUUID();
      const primeira = await recarga(chave).expect(201);
      const segunda = await recarga(chave).expect(201);

      const corpoPrimeira: unknown = primeira.body;
      const corpoSegunda: unknown = segunda.body;
      expect(corpoSegunda).toEqual(corpoPrimeira);
      expect(segunda.headers['idempotent-replayed']).toBe('true');
      expect(primeira.headers['idempotent-replayed']).toBeUndefined();
      expect(execucoes).toBe(1);
    });

    it('recusa a mesma chave com corpo diferente', async () => {
      const chave = crypto.randomUUID();
      await recarga(chave).expect(201);
      const conflito: unknown = (await recarga(chave, { valorCentavos: 1 }).expect(409)).body;
      expect(conflito).toMatchObject({ codigo: 'IDEMPOTENCIA_CORPO_DIFERENTE' });
    });

    it('libera a chave quando a execucao falha', async () => {
      const chave = crypto.randomUUID();
      await recarga(chave, { valorCentavos: 5000, falhar: true }).expect(502);
      await recarga(chave, { valorCentavos: 5000, falhar: true }).expect(502);
      expect(execucoes).toBe(2);
    });

    it('isola a mesma chave entre organizacoes', async () => {
      const chave = crypto.randomUUID();
      await recarga(chave).expect(201);
      await http(app)
        .post('/v1/teste/recargas')
        .set('x-teste-organizacao', '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e70')
        .set('Idempotency-Key', chave)
        .send({ valorCentavos: 5000 })
        .expect(201);
      expect(execucoes).toBe(2);
    });
  });

  it('limita requisicoes por politica e responde 429 com Retry-After', async () => {
    for (let i = 0; i < 10; i++) {
      await http(app).post('/v1/teste/entrar').expect(201);
    }
    const bloqueada = await http(app).post('/v1/teste/entrar').expect(429);
    const corpo: unknown = bloqueada.body;
    expect(corpo).toMatchObject({ codigo: 'LIMITE_REQUISICOES_EXCEDIDO', status: 429 });
    expect(Number(bloqueada.headers['retry-after'])).toBeGreaterThan(0);
  });

  describe('guarda de Origin', () => {
    const cookie = `${COOKIE_SESSAO}=sessao-teste`;

    it('recusa escrita com sessao vinda de outra origem', async () => {
      const resposta = await http(app)
        .post('/v1/teste/alterar')
        .set('Cookie', cookie)
        .set('Origin', 'https://ataque.exemplo.com')
        .expect(403);
      const corpo: unknown = resposta.body;
      expect(corpo).toMatchObject({ codigo: 'SEGURANCA_ORIGEM_NAO_PERMITIDA' });
    });

    it('aceita escrita com sessao vinda da APP_URL e escrita sem sessao', async () => {
      await http(app)
        .post('/v1/teste/alterar')
        .set('Cookie', cookie)
        .set('Origin', APP_URL)
        .expect(201);
      await http(app).post('/v1/teste/alterar').expect(201);
    });
  });

  it('libera CORS com credenciais so para a APP_URL', async () => {
    const permitida = await http(app)
      .options('/v1/teste/alterar')
      .set('Origin', APP_URL)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Idempotency-Key,Content-Type');
    expect(permitida.headers['access-control-allow-origin']).toBe(APP_URL);
    expect(permitida.headers['access-control-allow-credentials']).toBe('true');
    expect(permitida.headers['access-control-allow-headers']).toContain('Idempotency-Key');

    const outra = await http(app)
      .options('/v1/teste/alterar')
      .set('Origin', 'https://ataque.exemplo.com')
      .set('Access-Control-Request-Method', 'POST');
    // Origem fixa: o navegador da outra origem recebe a APP_URL e bloqueia a resposta.
    expect(outra.headers['access-control-allow-origin']).toBe(APP_URL);

    const simples = await http(app).get('/v1/saude').set('Origin', APP_URL);
    expect(simples.headers['access-control-expose-headers']).toContain('X-Request-Id');
  });
});
