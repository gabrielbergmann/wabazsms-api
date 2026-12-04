import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { DeduplicadorWebhookPorta } from '../../aplicacao/portas/deduplicador-webhook.porta';

/** `SET NX` em `provedores:webhook:<chave>` (fluxo 7: entrega repetida não é processada). */
@Injectable()
export class DeduplicadorWebhookRedis implements DeduplicadorWebhookPorta {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async marcarSeNova(chave: string, ttlSegundos: number): Promise<boolean> {
    const resultado = await this.redis.set(
      `provedores:webhook:${chave}`,
      '1',
      'EX',
      ttlSegundos,
      'NX',
    );
    return resultado === 'OK';
  }
}
