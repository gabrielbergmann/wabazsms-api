import 'reflect-metadata';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModulo } from '../app.modulo';
import { criarDocumentoOpenApi } from '../compartilhado/apresentacao/openapi';
import { COMPLEMENTOS_OPENAPI, PREFIXO_GLOBAL } from '../configurar-aplicacao';

/**
 * `pnpm openapi:exportar`: grava `openapi.json` na raiz sem conectar em banco ou Redis. O modo
 * `preview` do NestJS lê os metadados sem instanciar provedores (ADR-001.18 da spec 001).
 */
async function exportar(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModulo, {
    preview: true,
    logger: false,
  });
  app.setGlobalPrefix(PREFIXO_GLOBAL);
  const documento = criarDocumentoOpenApi(app, COMPLEMENTOS_OPENAPI);
  const destino = resolve(process.cwd(), 'openapi.json');
  await writeFile(destino, `${JSON.stringify(documento, null, 2)}\n`, 'utf8');
  await app.close();
  process.stdout.write(`OpenAPI gravado em ${destino}\n`);
}

exportar().catch((erro: unknown) => {
  process.stderr.write(
    `Falha ao exportar o OpenAPI: ${erro instanceof Error ? (erro.stack ?? erro.message) : 'erro desconhecido'}\n`,
  );
  process.exit(1);
});
