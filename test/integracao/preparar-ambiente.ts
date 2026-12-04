import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { ARQUIVO_AMBIENTE_INTEGRACAO, type AmbienteIntegracao } from './arquivo-ambiente';
import { IMAGEM_POSTGRES, IMAGEM_REDIS } from './imagens';

declare global {
  var containersIntegracao:
    { postgres: StartedPostgreSqlContainer; redis: StartedRedisContainer } | undefined;
}

/**
 * Sobe PostgreSQL e Redis descartáveis uma vez por execução, aplica as migrações versionadas
 * (`prisma migrate deploy`, como em produção) e grava as URLs para os testes.
 */
export default async function prepararAmbiente(): Promise<void> {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer(IMAGEM_POSTGRES).withDatabase('wabazsms_teste').start(),
    new RedisContainer(IMAGEM_REDIS).start(),
  ]);
  const ambiente: AmbienteIntegracao = {
    BANCO_URL: postgres.getConnectionUri(),
    REDIS_URL: redis.getConnectionUrl(),
  };

  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    stdio: 'ignore',
    env: { ...process.env, ...ambiente },
  });

  writeFileSync(ARQUIVO_AMBIENTE_INTEGRACAO, JSON.stringify(ambiente));
  globalThis.containersIntegracao = { postgres, redis };
}
