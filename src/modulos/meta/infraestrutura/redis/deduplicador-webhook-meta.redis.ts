import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { DeduplicadorWebhookMetaPorta } from '../../aplicacao/portas/webhook-meta.porta';

function chave(resumo: string): string {
  return `meta-webhook:${resumo}`;
}

/** `SET NX` em `meta-webhook:<sha256 do corpo>` (ADR-007: a Meta reenvia por até 7 dias). */
@Injectable()
export class DeduplicadorWebhookMetaRedis implements DeduplicadorWebhookMetaPorta {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async marcarSeNova(resumo: string, ttlSegundos: number): Promise<boolean> {
    const resultado = await this.redis.set(chave(resumo), '1', 'EX', ttlSegundos, 'NX');
    return resultado === 'OK';
  }

  async esquecer(resumo: string): Promise<void> {
    await this.redis.del(chave(resumo));
  }
}
