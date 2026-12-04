import { beforeEach, describe, expect, it } from '@jest/globals';
import { Controller, HttpCode, Post } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { lastValueFrom, of, throwError } from 'rxjs';
import { ChaveIdempotenciaRepositorioMemoria } from '../../../../test/falsos/chave-idempotencia.repositorio.memoria';
import { ServicoIdempotencia } from '../../aplicacao/idempotencia/servico-idempotencia';
import type { ContextoRequisicao } from '../contexto-requisicao';
import { Idempotente } from './idempotente.decorator';
import { InterceptorIdempotencia } from './interceptor-idempotencia';

@Controller()
class ControladorTeste {
  @Post()
  @Idempotente()
  criar(): void {
    /* rota de teste */
  }

  @Post()
  @Idempotente()
  @HttpCode(200)
  confirmar(): void {
    /* rota de teste */
  }

  @Post()
  livre(): void {
    /* rota de teste */
  }
}

const ORGANIZACAO = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61';
const CHAVE = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e62';

interface Requisicao {
  method: string;
  originalUrl: string;
  body: unknown;
  contexto: ContextoRequisicao;
  get(nome: string): string | undefined;
}

describe('InterceptorIdempotencia', () => {
  let repositorio: ChaveIdempotenciaRepositorioMemoria;
  let interceptor: InterceptorIdempotencia;
  let cabecalhosResposta: Record<string, string>;
  let id = 0;

  beforeEach(() => {
    repositorio = new ChaveIdempotenciaRepositorioMemoria();
    const servico = new ServicoIdempotencia(
      repositorio,
      { gerar: () => `registro-${String(++id)}` },
      { agora: () => new Date('2026-12-03T10:00:00Z') },
      { validadeHoras: 24, travaSegundos: 60 },
    );
    interceptor = new InterceptorIdempotencia(new Reflector(), servico);
    cabecalhosResposta = {};
  });

  function execucao(
    metodo: 'criar' | 'confirmar' | 'livre',
    opcoes: { chave?: string; corpo?: unknown; organizacaoId?: string } = {},
  ): ExecutionContextHost {
    const req: Requisicao = {
      method: 'POST',
      originalUrl: '/v1/recargas?origem=app',
      body: opcoes.corpo ?? { valorCentavos: 5000 },
      contexto: {
        requestId: 'r1',
        ip: '127.0.0.1',
        ...(opcoes.organizacaoId === undefined ? {} : { organizacaoId: opcoes.organizacaoId }),
      },
      get: (nome) => (nome === 'Idempotency-Key' ? opcoes.chave : undefined),
    };
    const res = {
      setHeader: (nome: string, valor: string) => {
        cabecalhosResposta[nome] = valor;
      },
    };
    const controlador = new ControladorTeste();
    return new ExecutionContextHost([req, res], ControladorTeste, controlador[metodo]);
  }

  const completo = { chave: CHAVE, organizacaoId: ORGANIZACAO };

  it('ignora rota sem @Idempotente', async () => {
    const resposta = interceptor.intercept(execucao('livre'), { handle: () => of('ok') });
    await expect(lastValueFrom(resposta)).resolves.toBe('ok');
  });

  it('exige chave UUID e organizacao', () => {
    const handler = { handle: () => of('ok') };
    expect(() =>
      interceptor.intercept(execucao('criar', { organizacaoId: ORGANIZACAO }), handler),
    ).toThrow(expect.objectContaining({ codigo: 'IDEMPOTENCIA_CHAVE_AUSENTE' }));
    expect(() =>
      interceptor.intercept(
        execucao('criar', { chave: 'abc', organizacaoId: ORGANIZACAO }),
        handler,
      ),
    ).toThrow(expect.objectContaining({ codigo: 'IDEMPOTENCIA_CHAVE_INVALIDA' }));
    expect(() => interceptor.intercept(execucao('criar', { chave: CHAVE }), handler)).toThrow(
      expect.objectContaining({ codigo: 'IDEMPOTENCIA_SEM_ORGANIZACAO' }),
    );
  });

  it('executa uma vez, guarda status e corpo e repete a resposta', async () => {
    let execucoes = 0;
    const handler = {
      handle: () => {
        execucoes++;
        return of({ id: 'recarga-1' });
      },
    };

    const primeira = await lastValueFrom(
      interceptor.intercept(execucao('criar', completo), handler),
    );
    const segunda = await lastValueFrom(
      interceptor.intercept(execucao('criar', completo), handler),
    );

    expect(primeira).toEqual({ id: 'recarga-1' });
    expect(segunda).toEqual({ id: 'recarga-1' });
    expect(execucoes).toBe(1);
    expect(cabecalhosResposta['Idempotent-Replayed']).toBe('true');
    const [registro] = repositorio.registros.values();
    expect(registro).toMatchObject({ estado: 'CONCLUIDA', statusResposta: 201 });
  });

  it('usa o status do @HttpCode e guarda null para resposta vazia', async () => {
    await lastValueFrom(
      interceptor.intercept(execucao('confirmar', completo), { handle: () => of(undefined) }),
    );
    const [registro] = repositorio.registros.values();
    expect(registro).toMatchObject({ statusResposta: 200, corpoResposta: null });
  });

  it('recusa a mesma chave com corpo diferente', async () => {
    const handler = { handle: () => of({ id: 'recarga-1' }) };
    await lastValueFrom(interceptor.intercept(execucao('criar', completo), handler));

    const outra = interceptor.intercept(
      execucao('criar', { ...completo, corpo: { valorCentavos: 9999 } }),
      handler,
    );
    await expect(lastValueFrom(outra)).rejects.toMatchObject({
      codigo: 'IDEMPOTENCIA_CORPO_DIFERENTE',
    });
  });

  it('libera a chave quando a execucao falha', async () => {
    const falha = interceptor.intercept(execucao('criar', completo), {
      handle: () => throwError(() => new Error('provedor fora')),
    });
    await expect(lastValueFrom(falha)).rejects.toThrow('provedor fora');
    expect(repositorio.registros.size).toBe(0);

    const nova = interceptor.intercept(execucao('criar', completo), { handle: () => of('ok') });
    await expect(lastValueFrom(nova)).resolves.toBe('ok');
  });
});
