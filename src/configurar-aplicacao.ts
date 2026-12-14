import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger, LoggerErrorInterceptor } from 'nestjs-pino';
import { criarPipeValidacao } from './compartilhado/apresentacao/erros/pipe-validacao';
import {
  CABECALHO_IDEMPOTENCIA,
  CABECALHO_REPETIDA,
} from './compartilhado/apresentacao/idempotencia/idempotente.decorator';
import {
  CAMINHO_DOCS,
  type ComplementoOpenApi,
  configurarOpenApi,
  type RecorteDocumentoPublico,
} from './compartilhado/apresentacao/openapi';
import type { Ambiente } from './compartilhado/infraestrutura/config/ambiente.esquema';
import { CABECALHO_ID_REQUISICAO } from './compartilhado/infraestrutura/logs/gerar-id-requisicao';
import {
  complementarOpenApiIntegracoes,
  NOME_ESQUEMA_EVENTO_WEBHOOK,
} from './modulos/integracoes/apresentacao/openapi-integracoes';
import { LandingHostMiddleware } from './modulos/landings/infraestrutura/http/landing-host.middleware';

export const PREFIXO_GLOBAL = 'v1';

/** Acréscimos dos módulos ao OpenAPI (spec 009: esquema `EventoWebhook` e verificação). */
export const COMPLEMENTOS_OPENAPI: readonly ComplementoOpenApi[] = [complementarOpenApiIntegracoes];

/** `/v1/docs` e `/v1/openapi.json` mostram só a API pública (ADR-001.25). */
export const RECORTE_DOCUMENTO_PUBLICO: RecorteDocumentoPublico = {
  prefixoRotas: `/${PREFIXO_GLOBAL}/publica`,
  esquemasExtras: [NOME_ESQUEMA_EVENTO_WEBHOOK],
};
const UM_ANO_SEGUNDOS = 31_536_000;

const cabecalhosComuns = {
  hsts: { maxAge: UM_ANO_SEGUNDOS, includeSubDomains: true },
  referrerPolicy: { policy: 'no-referrer' as const },
};

/** CSP da API: nada é carregado a partir das respostas JSON (ADR-001.11 da spec 001). */
const helmetApi = helmet({
  ...cabecalhosComuns,
  contentSecurityPolicy: {
    useDefaults: false,
    directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  },
});

/** CSP da interface do Swagger em `/v1/docs` (arquivos servidos pela própria API). */
const helmetDocs = helmet({
  ...cabecalhosComuns,
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
});

/**
 * Configuração HTTP comum ao `main.ts`, aos testes de integração e ao exportador do OpenAPI:
 * host das landings, prefixo `/v1`, logger, cookies, helmet, CORS, pipe global e documentação.
 */
export function configurarAplicacao(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Ambiente, true>>(ConfigService);

  app.useLogger(app.get(Logger));
  app.useGlobalInterceptors(new LoggerErrorInterceptor());
  app.set('trust proxy', config.get('PROXY_CONFIAVEL_SALTOS', { infer: true }));
  // Host das landings (spec 008, ADR-001): antes de cookies, helmet, CORS, log de requisição e
  // rotas `/v1`; atende `<slug>.<LANDING_DOMINIO_BASE>` e encerra a resposta.
  app.use(app.get(LandingHostMiddleware).tratar);
  app.setGlobalPrefix(PREFIXO_GLOBAL);
  app.use(cookieParser());
  app.use((req: Request, res: Response, proximo: NextFunction) => {
    const helmetDaRota = req.path.startsWith(`/${CAMINHO_DOCS}`) ? helmetDocs : helmetApi;
    helmetDaRota(req, res, proximo);
  });
  app.enableCors({
    origin: new URL(config.get('APP_URL', { infer: true })).origin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: [
      'Content-Type',
      CABECALHO_IDEMPOTENCIA,
      CABECALHO_ID_REQUISICAO,
      'Authorization',
    ],
    exposedHeaders: [CABECALHO_ID_REQUISICAO, 'Retry-After', CABECALHO_REPETIDA],
  });
  app.useGlobalPipes(criarPipeValidacao());
  configurarOpenApi(app, COMPLEMENTOS_OPENAPI, RECORTE_DOCUMENTO_PUBLICO);
  app.enableShutdownHooks();
}
