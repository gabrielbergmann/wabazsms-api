import { describe, expect, it } from '@jest/globals';
import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { lastValueFrom, of } from 'rxjs';
import type {
  LimitadorRequisicoes,
  ResultadoLimite,
} from '../../aplicacao/limitador-requisicoes.porta';
import type { Ambiente } from '../../infraestrutura/config/ambiente.esquema';
import type { ContextoRequisicao } from '../contexto-requisicao';
import { InterceptorLimiteRequisicoes } from './interceptor-limite-requisicoes';
import { LimitarRequisicoes } from './limitar-requisicoes.decorator';

@Controller()
class ControladorTeste {
  @Get()
  @LimitarRequisicoes('autenticacao')
  entrar(): void {
    /* rota de teste */
  }

  @Get()
  @LimitarRequisicoes('financeiro')
  recarregar(): void {
    /* rota de teste */
  }

  @Get()
  @LimitarRequisicoes('apiPublica')
  publica(): void {
    /* rota de teste */
  }

  @Get()
  @LimitarRequisicoes('meta')
  conectarMeta(): void {
    /* rota de teste */
  }

  @Get()
  @LimitarRequisicoes('landingImagens')
  enviarImagem(): void {
    /* rota de teste */
  }

  @Get()
  @LimitarRequisicoes('landingPublica')
  landingPublica(): void {
    /* rota de teste */
  }

  @Get()
  @LimitarRequisicoes('plataforma')
  plataforma(): void {
    /* rota de teste */
  }

  @Get()
  @LimitarRequisicoes('extensao')
  extensao(): void {
    /* rota de teste */
  }

  @Get()
  livre(): void {
    /* rota de teste */
  }
}

class LimitadorFalso implements LimitadorRequisicoes {
  readonly chamadas: { chave: string; limite: number; janelaSegundos: number }[] = [];

  constructor(private readonly resultado: ResultadoLimite) {}

  consumir(chave: string, limite: number, janelaSegundos: number): Promise<ResultadoLimite> {
    this.chamadas.push({ chave, limite, janelaSegundos });
    return Promise.resolve(this.resultado);
  }
}

const config = new ConfigService<Ambiente, true>({
  LIMITE_AUTENTICACAO_POR_MINUTO: 10,
  LIMITE_FINANCEIRO_POR_MINUTO: 30,
  LIMITE_API_PUBLICA_POR_MINUTO: 120,
  LIMITE_META_POR_MINUTO: 10,
  LIMITE_LANDING_IMAGENS_POR_MINUTO: 30,
  LIMITE_LANDING_PUBLICA_POR_MINUTO: 120,
  LIMITE_PLATAFORMA_POR_MINUTO: 60,
  LIMITE_EXTENSAO_POR_MINUTO: 60,
});

function execucao(
  metodo: keyof ControladorTeste,
  contexto: Partial<ContextoRequisicao>,
  cabecalhos: Record<string, string>,
): ExecutionContextHost {
  const req = { contexto: { requestId: 'r1', ip: '10.0.0.1', ...contexto } };
  const res = {
    setHeader: (nome: string, valor: string) => {
      cabecalhos[nome] = valor;
    },
  };
  return new ExecutionContextHost([req, res], ControladorTeste, new ControladorTeste()[metodo]);
}

describe('InterceptorLimiteRequisicoes', () => {
  const permitido: ResultadoLimite = { permitido: true, restante: 9, reiniciaEmSegundos: 40 };

  it('conta pela politica e identificador certos', async () => {
    const limitador = new LimitadorFalso(permitido);
    const interceptor = new InterceptorLimiteRequisicoes(new Reflector(), limitador, config);
    const handler = { handle: () => of('ok') };

    await lastValueFrom(interceptor.intercept(execucao('entrar', {}, {}), handler));
    await lastValueFrom(
      interceptor.intercept(execucao('recarregar', { organizacaoId: 'org-1' }, {}), handler),
    );
    await lastValueFrom(interceptor.intercept(execucao('recarregar', {}, {}), handler));
    await lastValueFrom(
      interceptor.intercept(execucao('publica', { chaveApiId: 'chave-1' }, {}), handler),
    );
    await lastValueFrom(
      interceptor.intercept(execucao('conectarMeta', { organizacaoId: 'org-2' }, {}), handler),
    );
    await lastValueFrom(
      interceptor.intercept(execucao('enviarImagem', { organizacaoId: 'org-3' }, {}), handler),
    );
    await lastValueFrom(interceptor.intercept(execucao('enviarImagem', {}, {}), handler));
    await lastValueFrom(
      interceptor.intercept(execucao('landingPublica', { organizacaoId: 'org-3' }, {}), handler),
    );
    await lastValueFrom(
      interceptor.intercept(execucao('plataforma', { usuarioId: 'u-1' }, {}), handler),
    );
    await lastValueFrom(interceptor.intercept(execucao('plataforma', {}, {}), handler));
    await lastValueFrom(
      interceptor.intercept(execucao('extensao', { sessaoId: 's-1' }, {}), handler),
    );
    await lastValueFrom(interceptor.intercept(execucao('extensao', {}, {}), handler));

    expect(limitador.chamadas).toEqual([
      { chave: 'autenticacao:ip:10.0.0.1', limite: 10, janelaSegundos: 60 },
      { chave: 'financeiro:org-1', limite: 30, janelaSegundos: 60 },
      { chave: 'financeiro:ip:10.0.0.1', limite: 30, janelaSegundos: 60 },
      { chave: 'apiPublica:chave-1', limite: 120, janelaSegundos: 60 },
      { chave: 'meta:org-2', limite: 10, janelaSegundos: 60 },
      { chave: 'landingImagens:org-3', limite: 30, janelaSegundos: 60 },
      { chave: 'landingImagens:ip:10.0.0.1', limite: 30, janelaSegundos: 60 },
      { chave: 'landingPublica:ip:10.0.0.1', limite: 120, janelaSegundos: 60 },
      { chave: 'plataforma:usuario:u-1', limite: 60, janelaSegundos: 60 },
      { chave: 'plataforma:ip:10.0.0.1', limite: 60, janelaSegundos: 60 },
      { chave: 'extensao:sessao:s-1', limite: 60, janelaSegundos: 60 },
      { chave: 'extensao:ip:10.0.0.1', limite: 60, janelaSegundos: 60 },
    ]);
  });

  it('ignora rota sem politica', async () => {
    const limitador = new LimitadorFalso(permitido);
    const interceptor = new InterceptorLimiteRequisicoes(new Reflector(), limitador, config);
    await expect(
      lastValueFrom(interceptor.intercept(execucao('livre', {}, {}), { handle: () => of('ok') })),
    ).resolves.toBe('ok');
    expect(limitador.chamadas).toHaveLength(0);
  });

  it('responde 429 com Retry-After quando passa do limite', async () => {
    const limitador = new LimitadorFalso({ permitido: false, restante: 0, reiniciaEmSegundos: 17 });
    const interceptor = new InterceptorLimiteRequisicoes(new Reflector(), limitador, config);
    const cabecalhos: Record<string, string> = {};

    const resposta = interceptor.intercept(execucao('entrar', {}, cabecalhos), {
      handle: () => of('ok'),
    });

    await expect(lastValueFrom(resposta)).rejects.toMatchObject({
      codigo: 'LIMITE_REQUISICOES_EXCEDIDO',
      tipo: 'LIMITE_EXCEDIDO',
    });
    expect(cabecalhos['Retry-After']).toBe('17');
  });
});
