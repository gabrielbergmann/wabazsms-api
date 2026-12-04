/** Opções de conexão extraídas da REDIS_URL; servem ao ioredis e ao BullMQ. */
export interface OpcoesConexaoRedis {
  host: string;
  port: number;
  username?: string;
  password?: string;
  db?: number;
  tls?: Record<string, never>;
}

/** Converte a REDIS_URL em opções de conexão (o BullMQ cria as próprias conexões). */
export function opcoesRedisDaUrl(url: string): OpcoesConexaoRedis {
  const endereco = new URL(url);
  const banco = endereco.pathname.replace('/', '');
  return {
    host: endereco.hostname,
    port: endereco.port === '' ? 6379 : Number(endereco.port),
    ...(endereco.username === '' ? {} : { username: decodeURIComponent(endereco.username) }),
    ...(endereco.password === '' ? {} : { password: decodeURIComponent(endereco.password) }),
    ...(banco === '' ? {} : { db: Number(banco) }),
    ...(endereco.protocol === 'rediss:' ? { tls: {} } : {}),
  };
}
