import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import {
  LIMITADOR_REQUISICOES,
  type LimitadorRequisicoes,
} from '../../../../compartilhado/aplicacao/limitador-requisicoes.porta';
import { JANELA_LIMITE_SEGUNDOS } from '../../../../compartilhado/apresentacao/limites/interceptor-limite-requisicoes';
import type { Ambiente } from '../../../../compartilhado/infraestrutura/config/ambiente.esquema';
import {
  LandingPublicaControlador,
  RESPOSTA_INDISPONIVEL,
  type RespostaLanding,
} from '../../apresentacao/landing-publica.controlador';
import { SlugLanding } from '../../dominio/slug-landing.valor';

/** CSP exata do RF27; na prévia, `frame-ancestors` libera só a origem do app (RF29). */
export function politicaConteudo(frameAncestors: string): string {
  return `default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors ${frameAncestors}`;
}

const METODOS_PERMITIDOS = new Set(['GET', 'HEAD']);
const UM_ANO_SEGUNDOS = 31_536_000;

/**
 * Resultado da leitura do `Host`: `undefined` = não é o domínio das landings (segue para a
 * API); `null` = domínio das landings sem um slug válido (404 genérico); senão, o slug.
 */
export function slugDoHost(
  host: string | undefined,
  dominioBase: string,
): string | null | undefined {
  if (host === undefined) return undefined;
  const nome = host.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (nome === dominioBase) return null;
  const sufixo = `.${dominioBase}`;
  if (!nome.endsWith(sufixo)) return undefined;
  const rotulo = nome.slice(0, -sufixo.length);
  return SlugLanding.motivoRecusa(rotulo) === null ? rotulo : null;
}

/**
 * Middleware de host (ADR-001), registrado com `app.use` antes de cookies, helmet, CORS, guarda
 * de `Origin`, log de requisição e rotas `/v1`: atende o domínio das landings e encerra a
 * resposta. Não lê nem grava cookie; o token da prévia não vai para log (RNF07).
 */
@Injectable()
export class LandingHostMiddleware {
  private readonly dominioBase: string;
  private readonly limitePorMinuto: number;
  private readonly origemApp: string;
  private readonly producao: boolean;

  constructor(
    config: ConfigService<Ambiente, true>,
    @Inject(LIMITADOR_REQUISICOES) private readonly limitador: LimitadorRequisicoes,
    private readonly controlador: LandingPublicaControlador,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LandingHostMiddleware.name);
    this.dominioBase = config.get('LANDING_DOMINIO_BASE', { infer: true });
    this.limitePorMinuto = config.get('LIMITE_LANDING_PUBLICA_POR_MINUTO', { infer: true });
    this.origemApp = new URL(config.get('APP_URL', { infer: true })).origin;
    this.producao = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  /** Função para `app.use` (já ligada à instância). */
  readonly tratar = (req: Request, res: Response, proximo: NextFunction): void => {
    const slug = slugDoHost(req.headers.host, this.dominioBase);
    if (slug === undefined) {
      proximo();
      return;
    }
    void this.atender(req, res, slug);
  };

  private async atender(req: Request, res: Response, slug: string | null): Promise<void> {
    try {
      if (!METODOS_PERMITIDOS.has(req.method)) {
        res.setHeader('Allow', 'GET, HEAD');
        this.enviar(res, { ...RESPOSTA_INDISPONIVEL, status: 405 });
        return;
      }
      const limite = await this.limitador.consumir(
        `landingPublica:ip:${req.ip ?? 'desconhecido'}`,
        this.limitePorMinuto,
        JANELA_LIMITE_SEGUNDOS,
      );
      if (!limite.permitido) {
        res.setHeader('Retry-After', String(limite.reiniciaEmSegundos));
        this.enviar(res, { ...RESPOSTA_INDISPONIVEL, status: 429 });
        return;
      }
      if (slug === null) {
        this.enviar(res, RESPOSTA_INDISPONIVEL);
        return;
      }
      const url = new URL(req.originalUrl, 'http://landing.invalid');
      const token = url.searchParams.get('previa');
      const resposta = await this.controlador.atender({
        slug,
        caminho: url.pathname,
        ...(token === null || token === '' ? {} : { tokenPrevia: token }),
      });
      this.enviar(res, resposta);
    } catch (erro) {
      // Só o slug e o caminho (sem a consulta, onde pode estar o token da prévia).
      this.logger.error({ err: erro, slug, caminho: req.path }, 'falha ao servir landing');
      if (!res.headersSent) {
        this.enviar(res, { ...RESPOSTA_INDISPONIVEL, status: 503 });
      }
    }
  }

  private enviar(res: Response, resposta: RespostaLanding): void {
    res.removeHeader('X-Powered-By');
    res.setHeader(
      'Content-Security-Policy',
      politicaConteudo(resposta.previa ? this.origemApp : "'none'"),
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (this.producao) {
      res.setHeader('Strict-Transport-Security', `max-age=${String(UM_ANO_SEGUNDOS)}`);
    }
    if (resposta.previa) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', cacheDa(resposta));
    res.status(resposta.status).type(resposta.tipoConteudo).send(resposta.corpo);
  }
}

function cacheDa(resposta: RespostaLanding): string {
  if (resposta.previa || resposta.status !== 200) return 'no-store';
  return resposta.tipo === 'IMAGEM' ? 'public, max-age=300' : 'public, max-age=60';
}
