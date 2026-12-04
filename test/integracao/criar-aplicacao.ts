import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModulo } from '../../src/app.modulo';
import { configurarAplicacao } from '../../src/configurar-aplicacao';

/** Provider trocado só no teste (porta externa falsa: Turnstile, Google, e-mail, logs). */
export interface Substituicao {
  provide: string | symbol | Type;
  useValue: unknown;
}

/**
 * Sobe a aplicação inteira (com a mesma configuração do main.ts), controladores de teste e
 * providers substituídos. A configuração vem do ambiente, lido na importação dos módulos, por
 * isso os testes trocam providers em vez de variáveis de ambiente.
 */
export async function criarAplicacao(
  controladoresDeTeste: Type[] = [],
  substituicoes: readonly Substituicao[] = [],
): Promise<NestExpressApplication> {
  let construtor = Test.createTestingModule({
    imports: [AppModulo],
    controllers: controladoresDeTeste,
  });
  for (const substituicao of substituicoes) {
    construtor = construtor.overrideProvider(substituicao.provide).useValue(substituicao.useValue);
  }
  const modulo = await construtor.compile();
  const app = modulo.createNestApplication<NestExpressApplication>({
    bufferLogs: true,
    rawBody: true,
  });
  configurarAplicacao(app);
  await app.init();
  return app;
}
