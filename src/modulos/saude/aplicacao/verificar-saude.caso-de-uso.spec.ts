import { describe, expect, it, jest } from '@jest/globals';
import type { NomeDependencia, VerificadorSaude } from './verificador-saude.porta';
import {
  TEMPO_LIMITE_VERIFICACAO_MS,
  VerificarSaudeCasoDeUso,
} from './verificar-saude.caso-de-uso';

const verificador = (
  nome: NomeDependencia,
  verificar: () => Promise<boolean>,
): VerificadorSaude => ({ nome, verificar });

describe('VerificarSaudeCasoDeUso', () => {
  it('responde ok quando banco e redis respondem', async () => {
    const casoDeUso = new VerificarSaudeCasoDeUso([
      verificador('banco', () => Promise.resolve(true)),
      verificador('redis', () => Promise.resolve(true)),
    ]);
    await expect(casoDeUso.executar()).resolves.toEqual({
      status: 'ok',
      verificacoes: { banco: 'ok', redis: 'ok' },
    });
  });

  it('marca falha quando a verificacao lanca erro', async () => {
    const casoDeUso = new VerificarSaudeCasoDeUso([
      verificador('banco', () => Promise.reject(new Error('conexao recusada'))),
      verificador('redis', () => Promise.resolve(true)),
    ]);
    await expect(casoDeUso.executar()).resolves.toEqual({
      status: 'indisponivel',
      verificacoes: { banco: 'falha', redis: 'ok' },
    });
  });

  it('marca falha quando a verificacao passa do tempo limite', async () => {
    jest.useFakeTimers();
    try {
      const casoDeUso = new VerificarSaudeCasoDeUso([
        verificador('banco', () => Promise.resolve(true)),
        verificador('redis', () => new Promise<boolean>(() => undefined)),
      ]);
      const relatorio = casoDeUso.executar();
      await jest.advanceTimersByTimeAsync(TEMPO_LIMITE_VERIFICACAO_MS);
      await expect(relatorio).resolves.toEqual({
        status: 'indisponivel',
        verificacoes: { banco: 'ok', redis: 'falha' },
      });
    } finally {
      jest.useRealTimers();
    }
  });
});
