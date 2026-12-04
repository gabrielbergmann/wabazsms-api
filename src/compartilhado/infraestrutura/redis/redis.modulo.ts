import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Ambiente } from '../config/ambiente.esquema';
import { opcoesRedisDaUrl } from './opcoes-redis';

/** Conexão Redis de comandos (limites, tempo real, saúde). Filas têm conexões próprias. */
export const REDIS = Symbol('REDIS');

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Ambiente, true>): Redis =>
        // Requisição HTTP falha rápido se o Redis cair (skill redis).
        new Redis({
          ...opcoesRedisDaUrl(config.get('REDIS_URL', { infer: true })),
          maxRetriesPerRequest: 1,
        }),
    },
  ],
  exports: [REDIS],
})
export class RedisModulo implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.status !== 'end') {
      await this.redis.quit();
    }
  }
}
