import { Writable } from 'node:stream';
import { PARAMS_PROVIDER_TOKEN, type Params } from 'nestjs-pino';
import { criarOpcoesLog } from '../../src/compartilhado/infraestrutura/logs/opcoes-log';
import type { Substituicao } from './criar-aplicacao';

/**
 * Troca o destino do Pino por uma memória, com a mesma redação e serialização de produção e
 * nível `debug`, para conferir que nenhum segredo vai para o log (RNF03 e RNF06 da spec 002).
 */
export function capturarLogs(): { linhas: string[]; substituicao: Substituicao } {
  const linhas: string[] = [];
  const destino = new Writable({
    write(pedaco: Buffer | string, _codificacao, terminar) {
      linhas.push(String(pedaco));
      terminar();
    },
  });
  const opcoes = criarOpcoesLog({ LOG_NIVEL: 'debug', LOG_LEGIVEL: false });
  const pinoHttp = opcoes.pinoHttp;
  if (pinoHttp === undefined || Array.isArray(pinoHttp) || 'write' in pinoHttp) {
    throw new Error('opções de log inesperadas');
  }
  const params: Params = { ...opcoes, pinoHttp: [pinoHttp, destino] };
  return { linhas, substituicao: { provide: PARAMS_PROVIDER_TOKEN, useValue: params } };
}
