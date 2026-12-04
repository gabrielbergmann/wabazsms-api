import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModulo } from '../app.modulo';
import type { Ambiente } from '../compartilhado/infraestrutura/config/ambiente.esquema';
import { ehUrlLocal } from '../compartilhado/infraestrutura/semeadores/semeador';
import { SEMEADORES } from './semeadores';

/** `pnpm seed:local` (RF32): roda os semeadores em ordem, só contra serviços locais. */
async function semear(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModulo, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);
  try {
    const config = app.get<ConfigService<Ambiente, true>>(ConfigService);
    if (config.get('NODE_ENV', { infer: true }) === 'production') {
      throw new Error('o seed local nao roda com NODE_ENV=production');
    }
    if (!ehUrlLocal(config.get('BANCO_URL', { infer: true }))) {
      throw new Error('o seed local so roda contra banco em localhost');
    }
    for (const semeador of SEMEADORES) {
      logger.log(`semeando: ${semeador.nome}`, 'SeedLocal');
      await semeador.executar(app);
    }
    logger.log('seed local concluido', 'SeedLocal');
  } finally {
    await app.close();
  }
}

semear().catch((erro: unknown) => {
  process.stderr.write(
    `Falha no seed local: ${erro instanceof Error ? erro.message : 'erro desconhecido'}\n`,
  );
  process.exit(1);
});
