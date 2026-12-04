import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { describe, expect, it } from '@jest/globals';
import { PinoLogger } from 'nestjs-pino';
import { obterContextoRequisicao, type RequisicaoHttp } from './contexto-requisicao';
import { IdentidadeRequisicao } from './identidade-requisicao';

function requisicao(id: string | undefined, ip: string | undefined): RequisicaoHttp {
  const req: RequisicaoHttp = new IncomingMessage(new Socket());
  if (id !== undefined) req.id = id;
  req.ip = ip;
  return req;
}

describe('IdentidadeRequisicao', () => {
  it('grava usuario e organizacao no contexto da requisicao', () => {
    const logger = new PinoLogger({ pinoHttp: { level: 'silent' } });
    const req = requisicao('r1', '10.0.0.1');

    logger.runInContext(() => {
      new IdentidadeRequisicao(logger).definir(req, { usuarioId: 'u1', organizacaoId: 'o1' });
    });

    expect(obterContextoRequisicao(req)).toEqual({
      requestId: 'r1',
      ip: '10.0.0.1',
      usuarioId: 'u1',
      organizacaoId: 'o1',
    });
  });

  it('usa rastreio e IP vazios quando a requisicao nao os tem', () => {
    expect(obterContextoRequisicao(requisicao(undefined, undefined))).toEqual({
      requestId: '',
      ip: '',
    });
  });
});
