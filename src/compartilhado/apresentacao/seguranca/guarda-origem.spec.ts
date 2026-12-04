import { describe, expect, it } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import type { Request } from 'express';
import type { Ambiente } from '../../infraestrutura/config/ambiente.esquema';
import { COOKIE_SESSAO, GuardaOrigem } from './guarda-origem';

interface RequisicaoFalsa {
  method: string;
  cookies: Record<string, string>;
  cabecalhos: Record<string, string>;
}

function contexto({ method, cookies, cabecalhos }: RequisicaoFalsa): ExecutionContextHost {
  const req: Pick<Request, 'method' | 'cookies'> & { get(nome: string): string | undefined } = {
    method,
    cookies,
    get: (nome) => cabecalhos[nome.toLowerCase()],
  };
  return new ExecutionContextHost([req, {}, () => undefined]);
}

describe('GuardaOrigem', () => {
  const guarda = new GuardaOrigem(
    new ConfigService<Ambiente, true>({ APP_URL: 'http://localhost:5180' }),
  );
  const comSessao = { [COOKIE_SESSAO]: 'sessao-1' };

  it('libera leitura e requisicao sem cookie de sessao', () => {
    expect(
      guarda.canActivate(contexto({ method: 'GET', cookies: comSessao, cabecalhos: {} })),
    ).toBe(true);
    expect(guarda.canActivate(contexto({ method: 'POST', cookies: {}, cabecalhos: {} }))).toBe(
      true,
    );
  });

  it('libera escrita com Origin igual a APP_URL ou Referer da mesma origem', () => {
    expect(
      guarda.canActivate(
        contexto({
          method: 'POST',
          cookies: comSessao,
          cabecalhos: { origin: 'http://localhost:5180' },
        }),
      ),
    ).toBe(true);
    expect(
      guarda.canActivate(
        contexto({
          method: 'DELETE',
          cookies: comSessao,
          cabecalhos: { referer: 'http://localhost:5180/pedidos?x=1' },
        }),
      ),
    ).toBe(true);
  });

  it.each([
    [{}],
    [{ origin: 'https://ataque.exemplo.com' }],
    [{ origin: 'null' }],
    [{ referer: 'nao-e-url' }],
  ])('recusa escrita com sessao e origem %p', (cabecalhos: Record<string, string>) => {
    expect(() =>
      guarda.canActivate(contexto({ method: 'PATCH', cookies: comSessao, cabecalhos })),
    ).toThrow(
      expect.objectContaining({ codigo: 'SEGURANCA_ORIGEM_NAO_PERMITIDA', tipo: 'PROIBIDO' }),
    );
  });

  it('nao interfere fora de HTTP', () => {
    const rpc = new ExecutionContextHost([]);
    rpc.setType('rpc');
    expect(guarda.canActivate(rpc)).toBe(true);
  });
});
