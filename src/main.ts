import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModulo } from './app.modulo';
import type { Ambiente } from './compartilhado/infraestrutura/config/ambiente.esquema';
import { configurarAplicacao } from './configurar-aplicacao';

async function iniciar(): Promise<void> {
  // `rawBody`: a assinatura do webhook da ChipSMS é calculada sobre o corpo bruto (spec 005).
  const app = await NestFactory.create<NestExpressApplication>(AppModulo, {
    bufferLogs: true,
    rawBody: true,
  });
  configurarAplicacao(app);
  const config = app.get<ConfigService<Ambiente, true>>(ConfigService);
  await app.listen(config.get('PORTA', { infer: true }), '0.0.0.0');
}

iniciar().catch((erro: unknown) => {
  // Antes do logger existir (ex.: variável de ambiente inválida) só resta a saída de erro.
  process.stderr.write(
    `Falha ao iniciar a API: ${erro instanceof Error ? erro.message : 'erro desconhecido'}\n`,
  );
  process.exit(1);
});
