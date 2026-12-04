import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { VerificadorSaude } from '../aplicacao/verificador-saude.porta';

@Injectable()
export class VerificadorRedis implements VerificadorSaude {
  readonly nome = 'redis';

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async verificar(): Promise<boolean> {
    await this.redis.ping();
    return true;
  }
}
