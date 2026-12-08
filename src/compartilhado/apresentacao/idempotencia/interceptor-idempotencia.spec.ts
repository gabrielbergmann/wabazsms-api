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

  @Post()
  @Idempotente({ opcional: true })
  opcional(): void {
    /* rota de teste */
  }

  @Post()
  @Idempotente({ escopoParametro: 'organizacaoId' })
  plataforma(): void {
    /* rota de teste */
  }
}

const ORGANIZACAO = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e61';
const CHAVE = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e62';

interface Requisicao {
  method: string;
  originalUrl: string;
  body: unknown;
  params: Record<string, string>;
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
    metodo: 'criar' | 'confirmar' | 'livre' | 'opcional' | 'plataforma',
    opcoes: {
      chave?: string;
      corpo?: unknown;
      organizacaoId?: string;
      params?: Record<string, string>;
    } = {},
  ): ExecutionContextHost {
    const req: Requisicao = {
      method: 'POST',
      originalUrl: '/v1/recargas?origem=app',
      body: opcoes.corpo ?? { valorCentavos: 5000 },
      params: opcoes.params ?? {},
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

  it('com @Idempotente({ opcional: true }) passa sem chave e age quando ela vem', async () => {
    const semChave = interceptor.intercept(execucao('opcional', { organizacaoId: ORGANIZACAO }), {
      handle: () => of('ok'),
    });
    await expect(lastValueFrom(semChave)).resolves.toBe('ok');
    expect(() =>
      interceptor.intercept(execucao('opcional', { chave: 'abc', organizacaoId: ORGANIZACAO }), {
        handle: () => of('ok'),
      }),
    ).toThrow(expect.objectContaining({ codigo: 'IDEMPOTENCIA_CHAVE_INVALIDA' }));
    let execucoes = 0;
    const handler = { handle: () => of(`resposta-${String(++execucoes)}`) };
    await lastValueFrom(interceptor.intercept(execucao('opcional', completo), handler));
    const repetida = await lastValueFrom(
      interceptor.intercept(execucao('opcional', completo), handler),
    );
    expect(repetida).toBe('resposta-1');
    expect(cabecalhosResposta['Idempotent-Replayed']).toBe('true');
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

  it('com escopoParametro escopa a chave pelo parâmetro da rota, sem organização no contexto', async () => {
    const handler = { handle: () => of({ id: 'ajuste-1' }) };
    expect(() => interceptor.intercept(execucao('plataforma', { chave: CHAVE }), handler)).toThrow(
      expect.objectContaining({ codigo: 'IDEMPOTENCIA_ESCOPO_INVALIDO' }),
    );
    expect(() =>
      interceptor.intercept(
        execucao('plataforma', { chave: CHAVE, params: { organizacaoId: 'nao-uuid' } }),
        handler,
      ),
    ).toThrow(expect.objectContaining({ codigo: 'IDEMPOTENCIA_ESCOPO_INVALIDO' }));

    const comEscopo = { chave: CHAVE, params: { organizacaoId: ORGANIZACAO.toUpperCase() } };
    await lastValueFrom(interceptor.intercept(execucao('plataforma', comEscopo), handler));
    const repetida = await lastValueFrom(
      interceptor.intercept(execucao('plataforma', comEscopo), handler),
    );
    expect(repetida).toEqual({ id: 'ajuste-1' });
    const [registro] = repositorio.registros.values();
    expect(registro).toMatchObject({ organizacaoId: ORGANIZACAO });
  });
});
