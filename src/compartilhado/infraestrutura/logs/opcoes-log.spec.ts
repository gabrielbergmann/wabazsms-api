import { describe, expect, it } from '@jest/globals';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { Writable } from 'node:stream';
import pino from 'pino';
import { validarAmbiente } from '../config/ambiente.esquema';
import { gerarIdRequisicao } from './gerar-id-requisicao';
import {
  caminhoSemConsulta,
  criarOpcoesLog,
  opcoesRedacao,
  serializarRequisicao,
  serializarResposta,
} from './opcoes-log';

function criarLoggerEmMemoria(): { logger: pino.Logger; linhas: () => Record<string, unknown>[] } {
  const saida: string[] = [];
  const destino = new Writable({
    write(pedaco: Buffer, _codificacao, pronto) {
      saida.push(pedaco.toString());
      pronto();
    },
  });
  const logger = pino({ redact: opcoesRedacao() }, destino);
  return {
    logger,
    linhas: () => saida.map((linha) => JSON.parse(linha) as Record<string, unknown>),
  };
}

function requisicao(cabecalhos: Record<string, string>, url = '/v1/x'): IncomingMessage {
  const req = new IncomingMessage(new Socket());
  req.headers = cabecalhos;
  req.url = url;
  req.method = 'GET';
  return req;
}

describe('opcoes de log', () => {
  it('redige campos sensiveis na raiz e em ate dois niveis', () => {
    const { logger, linhas } = criarLoggerEmMemoria();
    logger.info(
      {
        senha: 'segredo1',
        usuario: { cpf: '12345678909', nome: 'Ana' },
        req: { headers: { authorization: 'Bearer abc', cookie: 'wabazsms_sessao=1' } },
        codigoErro: 'CARTEIRA_SALDO_INSUFICIENTE',
        codigo: '123456',
      },
      'teste',
    );
    const [linha] = linhas();
    expect(linha).toMatchObject({
      senha: '[REDIGIDO]',
      usuario: { cpf: '[REDIGIDO]', nome: 'Ana' },
      req: { headers: { authorization: '[REDIGIDO]', cookie: '[REDIGIDO]' } },
      codigoErro: 'CARTEIRA_SALDO_INSUFICIENTE',
      codigo: '[REDIGIDO]',
    });
  });

  it('serializa a requisicao sem query string nem cabecalhos', () => {
    const req = requisicao({ authorization: 'x' }, '/v1/webhooks/onlinesim?token=segredo');
    expect(serializarRequisicao(req)).toEqual({
      id: undefined,
      metodo: 'GET',
      rota: '/v1/webhooks/onlinesim',
    });
    expect(caminhoSemConsulta(undefined)).toBe('');
  });

  it('redige o token secreto do caminho do webhook da OnlineSim (spec 005)', () => {
    expect(caminhoSemConsulta('/v1/webhooks/provedores/onlinesim/AbC-123_xyz?x=1')).toBe(
      '/v1/webhooks/provedores/onlinesim/[REDIGIDO]',
    );
    expect(caminhoSemConsulta('/v1/webhooks/provedores/chipsms')).toBe(
      '/v1/webhooks/provedores/chipsms',
    );
  });

  it('serializa a resposta so com o status', () => {
    const res = new ServerResponse(requisicao({}));
    res.statusCode = 204;
    expect(serializarResposta(res)).toEqual({ status: 204 });
  });

  it('reaproveita X-Request-Id em formato UUID e gera UUID v7 nos demais casos', () => {
    const recebido = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61';
    const resA = new ServerResponse(requisicao({}));
    expect(gerarIdRequisicao(requisicao({ 'x-request-id': recebido }), resA)).toBe(recebido);
    expect(resA.getHeader('X-Request-Id')).toBe(recebido);

    const resB = new ServerResponse(requisicao({}));
    const gerado = gerarIdRequisicao(requisicao({ 'x-request-id': 'texto; injetado' }), resB);
    expect(gerado).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
  });

  it('monta as opcoes do pino-http conforme o ambiente', () => {
    const local = criarOpcoesLog(validarAmbiente({ LOG_LEGIVEL: 'true', LOG_NIVEL: 'debug' }));
    const pinoHttp = local.pinoHttp as Record<string, unknown>;
    expect(pinoHttp['level']).toBe('debug');
    expect(pinoHttp['transport']).toEqual({ target: 'pino-pretty' });

    const padrao = criarOpcoesLog(validarAmbiente({})).pinoHttp as Record<string, unknown>;
    expect(padrao['transport']).toBeUndefined();

    const nivel = padrao['customLogLevel'] as (
      req: IncomingMessage,
      res: ServerResponse,
      erro?: Error,
    ) => string;
    const res = new ServerResponse(requisicao({}));
    res.statusCode = 200;
    expect(nivel(requisicao({}), res)).toBe('info');
    res.statusCode = 404;
    expect(nivel(requisicao({}), res)).toBe('warn');
    res.statusCode = 500;
    expect(nivel(requisicao({}), res)).toBe('error');
    res.statusCode = 200;
    expect(nivel(requisicao({}), res, new Error('x'))).toBe('error');

    const autoLogging = padrao['autoLogging'] as { ignore: (req: IncomingMessage) => boolean };
    expect(autoLogging.ignore(requisicao({}, '/v1/saude'))).toBe(true);
    expect(autoLogging.ignore(requisicao({}, '/v1/pedidos'))).toBe(false);

    const props = padrao['customProps'] as (req: IncomingMessage & { id: string }) => unknown;
    const comId = Object.assign(requisicao({}), { id: 'abc' });
    expect(props(comId)).toEqual({ requestId: 'abc' });
  });
});
