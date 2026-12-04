import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { ARQUIVO_AMBIENTE_INTEGRACAO } from './arquivo-ambiente';

// O ambiente dos testes não herda com garantia o process.env do globalSetup: lemos do arquivo.
const ambiente = z
  .object({ BANCO_URL: z.string().min(1), REDIS_URL: z.string().min(1) })
  .parse(JSON.parse(readFileSync(ARQUIVO_AMBIENTE_INTEGRACAO, 'utf8')));

process.env['BANCO_URL'] = ambiente.BANCO_URL;
process.env['REDIS_URL'] = ambiente.REDIS_URL;
