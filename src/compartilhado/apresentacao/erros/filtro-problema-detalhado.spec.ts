import { describe, expect, it } from '@jest/globals';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { PinoLogger } from 'nestjs-pino';
import { ErroDominio } from '../../dominio/erro-dominio';
import { FiltroProblemaDetalhado } from './filtro-problema-detalhado';

class RespostaFalsa {
  headersSent = false;
  encerrada = false;
  status_ = 0;
  tipo = '';
  corpo: unknown;

  status(valor: number): this {
    this.status_ = valor;
    return this;
  }

  type(valor: string): this {
    this.tipo = valor;
    return this;
  }

  json(valor: unknown): this {
    this.corpo = valor;
    return this;
  }

  end(): void {
    this.encerrada = true;
  }
}

function executar(erro: unknown, resposta: RespostaFalsa): void {
  const filtro = new FiltroProblemaDetalhado(new PinoLogger({ pinoHttp: { level: 'silent' } }));
  const req = { originalUrl: '/v1/pedidos?pagina=2', id: 'rastreio-9' };
  filtro.catch(erro, new ExecutionContextHost([req, resposta]));
}

describe('FiltroProblemaDetalhado', () => {
  it('responde Problem Details com instance sem query e rastreio da requisicao', () => {
    const resposta = new RespostaFalsa();
    executar(
      new ErroDominio({ codigo: 'PEDIDO_X', tipo: 'CONFLITO', mensagemUsuario: 'Conflito.' }),
      resposta,
    );
    expect(resposta.status_).toBe(409);
    expect(resposta.tipo).toBe('application/problem+json');
    expect(resposta.corpo).toMatchObject({
      instance: '/v1/pedidos',
      rastreio: 'rastreio-9',
      codigo: 'PEDIDO_X',
    });
  });

  it('registra erro desconhecido e responde 500 generico', () => {
    const resposta = new RespostaFalsa();
    executar(new Error('quebrou'), resposta);
    expect(resposta.status_).toBe(500);
    expect(resposta.corpo).toMatchObject({ codigo: 'ERRO_INTERNO' });
  });

  it('so encerra a resposta quando os cabecalhos ja foram enviados', () => {
    const resposta = new RespostaFalsa();
    resposta.headersSent = true;
    executar(new Error('no meio do SSE'), resposta);
    expect(resposta.encerrada).toBe(true);
    expect(resposta.corpo).toBeUndefined();
  });
});
