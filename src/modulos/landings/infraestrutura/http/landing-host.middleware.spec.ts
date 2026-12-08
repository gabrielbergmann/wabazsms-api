import { describe, expect, it } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
import { loggerMemoria } from '../../../../../test/falsos/landings';
import type {
  LimitadorRequisicoes,
  ResultadoLimite,
} from '../../../../compartilhado/aplicacao/limitador-requisicoes.porta';
import type { Ambiente } from '../../../../compartilhado/infraestrutura/config/ambiente.esquema';
import type {
  LandingPublicaControlador,
  RequisicaoLanding,
  RespostaLanding,
} from '../../apresentacao/landing-publica.controlador';
import { LandingHostMiddleware, politicaConteudo, slugDoHost } from './landing-host.middleware';

const DOMINIO = 'lp.cronn.dev';
const TOKEN = 'T'.repeat(43);

class LimitadorFalso implements LimitadorRequisicoes {
  readonly chaves: string[] = [];
  resultado: ResultadoLimite = { permitido: true, restante: 10, reiniciaEmSegundos: 60 };
  erro: Error | null = null;

  consumir(chave: string): Promise<ResultadoLimite> {
    this.chaves.push(chave);
    if (this.erro !== null) return Promise.reject(this.erro);
    return Promise.resolve(this.resultado);
  }
}

class ControladorFalso {
  readonly requisicoes: RequisicaoLanding[] = [];
  resposta: RespostaLanding = {
    status: 200,
    tipo: 'PAGINA',
    tipoConteudo: 'text/html; charset=utf-8',
    corpo: '<p>ok</p>',
    previa: false,
  };
  erro: Error | null = null;

  atender(requisicao: RequisicaoLanding): Promise<RespostaLanding> {
    this.requisicoes.push(requisicao);
    if (this.erro !== null) return Promise.reject(this.erro);
    return Promise.resolve(this.resposta);
  }
}

interface RespostaGravada {
  status: number;
  tipo: string;
  corpo: unknown;
  cabecalhos: Map<string, string>;
  removidos: string[];
}

function respostaFalsa() {
  const gravada: RespostaGravada = {
    status: 0,
    tipo: '',
    corpo: undefined,
    cabecalhos: new Map(),
    removidos: [],
  };
  let terminar: () => void = () => undefined;
  const fim = new Promise<void>((resolver) => {
    terminar = resolver;
  });
  const res = {
    headersSent: false,
    setHeader(nome: string, valor: string) {
      gravada.cabecalhos.set(nome.toLowerCase(), valor);
      return res;
    },
    removeHeader(nome: string) {
      gravada.removidos.push(nome);
    },
    status(codigo: number) {
      gravada.status = codigo;
      return res;
    },
    type(tipo: string) {
      gravada.tipo = tipo;
      return res;
    },
    send(corpo: unknown) {
      gravada.corpo = corpo;
      terminar();
      return res;
    },
  };
  return { res: res as unknown as Response, gravada, fim };
}

function montar(ambiente: Partial<Record<keyof Ambiente, unknown>> = {}) {
  const valores: Partial<Record<keyof Ambiente, unknown>> = {
    LANDING_DOMINIO_BASE: DOMINIO,
    LIMITE_LANDING_PUBLICA_POR_MINUTO: 120,
    APP_URL: 'https://app.wabazsms.com.br/painel',
    NODE_ENV: 'test',
    ...ambiente,
  };
  const config = {
    get: (chave: keyof Ambiente) => valores[chave],
  } as unknown as ConfigService<Ambiente, true>;
  const limitador = new LimitadorFalso();
  const controlador = new ControladorFalso();
  const logger = loggerMemoria();
  const middleware = new LandingHostMiddleware(
    config,
    limitador,
    controlador as unknown as LandingPublicaControlador,
    logger,
  );
  return { middleware, limitador, controlador, logger };
}

async function chamar(
  middleware: LandingHostMiddleware,
  requisicao: { host?: string; method?: string; url?: string; ip?: string },
) {
  const { res, gravada, fim } = respostaFalsa();
  const url = requisicao.url ?? '/';
  const req = {
    headers: requisicao.host === undefined ? {} : { host: requisicao.host },
    method: requisicao.method ?? 'GET',
    originalUrl: url,
    path: url.split('?')[0],
    ip: requisicao.ip,
  } as unknown as Request;
  const estado = { seguiu: false };
  const proximo: NextFunction = () => {
    estado.seguiu = true;
  };
  middleware.tratar(req, res, proximo);
  if (!estado.seguiu) await fim;
  return { seguiu: estado.seguiu, gravada };
}

describe('slugDoHost', () => {
  it('extrai o slug de um rótulo válido, sem porta, sem ponto final e sem caixa', () => {
    expect(slugDoHost('atlas.lp.cronn.dev', DOMINIO)).toBe('atlas');
    expect(slugDoHost('Atlas-Digital.LP.cronn.dev:443', DOMINIO)).toBe('atlas-digital');
    expect(slugDoHost('atlas.lp.cronn.dev.', DOMINIO)).toBe('atlas');
  });

  it('domínio das landings sem slug válido: null (404 genérico)', () => {
    expect(slugDoHost('lp.cronn.dev', DOMINIO)).toBeNull();
    expect(slugDoHost('a.b.lp.cronn.dev', DOMINIO)).toBeNull();
    expect(slugDoHost('-x.lp.cronn.dev', DOMINIO)).toBeNull();
    expect(slugDoHost('api.lp.cronn.dev', DOMINIO)).toBeNull();
  });

  it('outro host: undefined (segue para a API)', () => {
    expect(slugDoHost(undefined, DOMINIO)).toBeUndefined();
    expect(slugDoHost('api.wabazsms.com.br', DOMINIO)).toBeUndefined();
    expect(slugDoHost('atlaslp.cronn.dev', DOMINIO)).toBeUndefined();
  });
});

describe('LandingHostMiddleware (ADR-001, RF27)', () => {
  it('host da API segue para o próximo middleware sem tocar a resposta', async () => {
    const { middleware, limitador } = montar();
    const { seguiu, gravada } = await chamar(middleware, { host: 'api.wabazsms.com.br' });
    expect(seguiu).toBe(true);
    expect(gravada.status).toBe(0);
    expect(limitador.chaves).toEqual([]);
  });

  it('serve a página com a CSP exata e os cabeçalhos de segurança', async () => {
    const { middleware, controlador, limitador } = montar();
    const { seguiu, gravada } = await chamar(middleware, {
      host: 'atlas.lp.cronn.dev',
      url: '/termos',
      ip: '10.1.1.1',
    });
    expect(seguiu).toBe(false);
    expect(controlador.requisicoes).toEqual([{ slug: 'atlas', caminho: '/termos' }]);
    expect(limitador.chaves).toEqual(['landingPublica:ip:10.1.1.1']);
    expect(gravada.status).toBe(200);
    expect(gravada.tipo).toBe('text/html; charset=utf-8');
    expect(gravada.corpo).toBe('<p>ok</p>');
    expect(gravada.cabecalhos.get('content-security-policy')).toBe(
      "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    expect(gravada.cabecalhos.get('x-content-type-options')).toBe('nosniff');
    expect(gravada.cabecalhos.get('referrer-policy')).toBe('no-referrer');
    expect(gravada.cabecalhos.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(gravada.cabecalhos.get('cache-control')).toBe('public, max-age=60');
    expect(gravada.cabecalhos.has('strict-transport-security')).toBe(false);
    expect(gravada.cabecalhos.has('x-robots-tag')).toBe(false);
    expect(gravada.cabecalhos.has('set-cookie')).toBe(false);
    expect(gravada.removidos).toContain('X-Powered-By');
  });

  it('imagem com cache de 5 minutos; HSTS só em produção', async () => {
    const { middleware, controlador } = montar({ NODE_ENV: 'production' });
    controlador.resposta = {
      status: 200,
      tipo: 'IMAGEM',
      tipoConteudo: 'image/webp',
      corpo: Buffer.from('webp'),
      previa: false,
    };
    const { gravada } = await chamar(middleware, { host: 'atlas.lp.cronn.dev' });
    expect(gravada.cabecalhos.get('cache-control')).toBe('public, max-age=300');
    expect(gravada.cabecalhos.get('strict-transport-security')).toBe('max-age=31536000');
  });

  it('prévia: token repassado, noindex, sem cache e moldura liberada só para o app (RF29)', async () => {
    const { middleware, controlador } = montar();
    controlador.resposta = { ...controlador.resposta, previa: true };
    const { gravada } = await chamar(middleware, {
      host: 'atlas.lp.cronn.dev',
      url: `/privacidade?previa=${TOKEN}`,
    });
    expect(controlador.requisicoes).toEqual([
      { slug: 'atlas', caminho: '/privacidade', tokenPrevia: TOKEN },
    ]);
    expect(gravada.cabecalhos.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(gravada.cabecalhos.get('cache-control')).toBe('no-store');
    expect(gravada.cabecalhos.get('content-security-policy')).toBe(
      politicaConteudo('https://app.wabazsms.com.br'),
    );
  });

  it('`previa` vazia não vira token; sem IP conta como desconhecido', async () => {
    const { middleware, controlador, limitador } = montar();
    await chamar(middleware, { host: 'atlas.lp.cronn.dev', url: '/?previa=' });
    expect(controlador.requisicoes).toEqual([{ slug: 'atlas', caminho: '/' }]);
    expect(limitador.chaves).toEqual(['landingPublica:ip:desconhecido']);
  });

  it('404 do controlador sai sem cache', async () => {
    const { middleware, controlador } = montar();
    controlador.resposta = { ...controlador.resposta, status: 404, tipo: 'INDISPONIVEL' };
    const { gravada } = await chamar(middleware, { host: 'atlas.lp.cronn.dev', url: '/x' });
    expect(gravada.status).toBe(404);
    expect(gravada.cabecalhos.get('cache-control')).toBe('no-store');
  });

  it('slug inválido no domínio das landings: 404 genérico sem chamar o controlador', async () => {
    const { middleware, controlador } = montar();
    const { gravada } = await chamar(middleware, { host: 'lp.cronn.dev' });
    expect(gravada.status).toBe(404);
    expect(String(gravada.corpo)).toContain('Página indisponível');
    expect(controlador.requisicoes).toEqual([]);
  });

  it('método diferente de GET e HEAD: 405 com Allow', async () => {
    const { middleware, controlador, limitador } = montar();
    const { gravada } = await chamar(middleware, { host: 'atlas.lp.cronn.dev', method: 'POST' });
    expect(gravada.status).toBe(405);
    expect(gravada.cabecalhos.get('allow')).toBe('GET, HEAD');
    expect(controlador.requisicoes).toEqual([]);
    expect(limitador.chaves).toEqual([]);
    const head = await chamar(middleware, { host: 'atlas.lp.cronn.dev', method: 'HEAD' });
    expect(head.gravada.status).toBe(200);
  });

  it('limite por IP estourado: 429 com Retry-After', async () => {
    const { middleware, limitador, controlador } = montar();
    limitador.resultado = { permitido: false, restante: 0, reiniciaEmSegundos: 42 };
    const { gravada } = await chamar(middleware, { host: 'atlas.lp.cronn.dev' });
    expect(gravada.status).toBe(429);
    expect(gravada.cabecalhos.get('retry-after')).toBe('42');
    expect(controlador.requisicoes).toEqual([]);
  });

  it('falha interna: 503 genérico, log só com slug e caminho (sem o token)', async () => {
    const { middleware, controlador, logger } = montar();
    controlador.erro = new Error('banco fora');
    const { gravada } = await chamar(middleware, {
      host: 'atlas.lp.cronn.dev',
      url: `/?previa=${TOKEN}`,
    });
    expect(gravada.status).toBe(503);
    expect(gravada.cabecalhos.get('cache-control')).toBe('no-store');
    expect(logger.erros).toHaveLength(1);
    expect(JSON.stringify(logger.erros[0]?.[0] ?? {})).not.toContain(TOKEN);
    expect(logger.erros[0]?.[0]).toMatchObject({ slug: 'atlas', caminho: '/' });
  });

  it('falha do limitador também vira 503', async () => {
    const { middleware, limitador } = montar();
    limitador.erro = new Error('redis fora');
    const { gravada } = await chamar(middleware, { host: 'atlas.lp.cronn.dev' });
    expect(gravada.status).toBe(503);
  });

  it('falha depois de começar a resposta não tenta responder de novo', async () => {
    const { middleware, logger } = montar();
    const { res, gravada } = respostaFalsa();
    let chamadas = 0;
    const original = res.send.bind(res);
    Object.assign(res, {
      headersSent: false,
      send: (corpo: unknown) => {
        chamadas += 1;
        Object.assign(res, { headersSent: true });
        original(corpo);
        throw new Error('conexão caiu');
      },
    });
    const req = {
      headers: { host: 'atlas.lp.cronn.dev' },
      method: 'GET',
      originalUrl: '/',
      path: '/',
      ip: '10.0.0.1',
    } as unknown as Request;
    middleware.tratar(req, res, () => undefined);
    await new Promise((resolver) => setImmediate(resolver));
    expect(chamadas).toBe(1);
    expect(gravada.status).toBe(200);
    expect(logger.erros).toHaveLength(1);
  });
});
