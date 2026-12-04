import { join } from 'node:path';

/** Arquivo (ignorado pelo Git) em que o globalSetup grava as URLs dos containers. */
export const ARQUIVO_AMBIENTE_INTEGRACAO = join(__dirname, '.ambiente-integracao.json');

export interface AmbienteIntegracao {
  BANCO_URL: string;
  REDIS_URL: string;
}
