import 'dotenv/config';
import { defineConfig } from 'prisma/config';

/**
 * Configuração do Prisma 7 (ADR-001.17 da spec 001). A URL vem de BANCO_URL; fora de produção,
 * o padrão é o PostgreSQL do compose.yaml (mesmo padrão da validação de ambiente da API).
 */
const URL_LOCAL = 'postgresql://wabazsms:wabazsms@localhost:54329/wabazsms';
const producao = process.env['NODE_ENV'] === 'production';
const url = process.env['BANCO_URL'] ?? (producao ? undefined : URL_LOCAL);

if (url === undefined) {
  throw new Error('BANCO_URL nao definida. Configure a variavel de ambiente.');
}

export default defineConfig({
  schema: 'prisma/schema',
  migrations: { path: 'prisma/migrations' },
  typedSql: { path: 'prisma/sql' },
  datasource: { url },
});
