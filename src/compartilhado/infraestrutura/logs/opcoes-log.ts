import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { redactOptions } from 'pino';
import { CAMPOS_SENSIVEIS, TEXTO_REDIGIDO } from '../../dominio/campos-sensiveis';
import type { Ambiente } from '../config/ambiente.esquema';
import { gerarIdRequisicao } from './gerar-id-requisicao';

/** Rotas que não geram log automático de fim de requisição. */
const ROTAS_SEM_LOG_AUTOMATICO = new Set(['/v1/saude']);

/**
 * Caminhos redigidos (RF12). O curinga `*` cobre um nível, então declaramos raiz, um e dois
 * níveis abaixo para cada campo sensível, mais os cabeçalhos de resposta.
 */
export function caminhosRedigidos(): string[] {
  const caminhos = CAMPOS_SENSIVEIS.flatMap((campo) => [
    `["${campo}"]`,
    `*["${campo}"]`,
    `*.*["${campo}"]`,
  ]);
  return [...caminhos, 'res.headers["set-cookie"]', 'err.config.url'];
}

export function opcoesRedacao(): redactOptions {
  return { paths: caminhosRedigidos(), censor: TEXTO_REDIGIDO };
}

/**
 * Rotas com segredo no próprio caminho (spec 005: token do webhook da OnlineSim). O trecho
 * secreto vira `[REDIGIDO]` em log e no `instance` do Problem Details.
 */
const CAMINHOS_COM_SEGREDO: readonly RegExp[] = [/^(\/v1\/webhooks\/provedores\/onlinesim\/)[^/]+/];

/** Caminho sem query string: provedores e webhooks podem levar segredo na URL. */
export function caminhoSemConsulta(url: string | undefined): string {
  const caminho = (url ?? '').split('?')[0] ?? '';
  return CAMINHOS_COM_SEGREDO.reduce(
    (atual, padrao) => atual.replace(padrao, `$1${TEXTO_REDIGIDO}`),
    caminho,
  );
}

export function serializarRequisicao(req: IncomingMessage): Record<string, unknown> {
  return { id: req.id, metodo: req.method, rota: caminhoSemConsulta(req.url) };
}

export function serializarResposta(res: ServerResponse): Record<string, unknown> {
  return { status: res.statusCode };
}

export function criarOpcoesLog(ambiente: Pick<Ambiente, 'LOG_NIVEL' | 'LOG_LEGIVEL'>): Params {
  return {
    pinoHttp: {
      level: ambiente.LOG_NIVEL,
      redact: opcoesRedacao(),
      genReqId: gerarIdRequisicao,
      customProps: (req: IncomingMessage) => ({ requestId: req.id }),
      serializers: { req: serializarRequisicao, res: serializarResposta },
      customLogLevel: (_req, res, erro) => {
        if (erro !== undefined || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      autoLogging: {
        ignore: (req) => ROTAS_SEM_LOG_AUTOMATICO.has(caminhoSemConsulta(req.url)),
      },
      ...(ambiente.LOG_LEGIVEL ? { transport: { target: 'pino-pretty' } } : {}),
    },
    assignResponse: true,
  };
}
