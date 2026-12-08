import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { TokenPreviaPorta } from '../../aplicacao/portas/token-previa.porta';

/** 32 bytes aleatórios (ADR-002), em base64url na URL da prévia. */
export const BYTES_TOKEN_PREVIA = 32;

const esquema = z.object({ landingId: z.uuid(), slug: z.string() });

/**
 * Token da prévia no Redis (`landing-previa:<sha256 do token>`, TTL =
 * `LANDING_PREVIA_VALIDADE_SEGUNDOS`). Só o hash vai para a chave: quem lê o Redis não monta
 * a URL da prévia.
 */
@Injectable()
export class TokenPreviaRedis implements TokenPreviaPorta {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async gerar(landingId: string, slug: string, validadeSegundos: number): Promise<string> {
    const token = randomBytes(BYTES_TOKEN_PREVIA).toString('base64url');
    await this.redis.set(
      this.chave(token),
      JSON.stringify({ landingId, slug }),
      'EX',
      validadeSegundos,
    );
    return token;
  }

  async validar(token: string, slug: string): Promise<string | null> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const bruto = await this.redis.get(this.chave(token));
    if (bruto === null) return null;
    const lido = esquema.safeParse(JSON.parse(bruto));
    return lido.success && lido.data.slug === slug ? lido.data.landingId : null;
  }

  private chave(token: string): string {
    return `landing-previa:${createHash('sha256').update(token).digest('hex')}`;
  }
}
