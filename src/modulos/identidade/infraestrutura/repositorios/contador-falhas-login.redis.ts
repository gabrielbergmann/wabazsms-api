import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type {
  ContadorFalhasLoginPorta,
  RegraFalhasLogin,
} from '../../aplicacao/portas/contador-falhas-login.porta';

const chaveConta = (chave: string): string => `limite:login-conta:${chave}`;

/**
 * Falhas de login por conta (ADR-009 da spec 002): `INCR` com janela; ao chegar no máximo, a
 * chave passa a viver o tempo do bloqueio.
 */
@Injectable()
export class ContadorFalhasLoginRedis implements ContadorFalhasLoginPorta {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async estaBloqueado(chave: string, regra: RegraFalhasLogin): Promise<boolean> {
    const valor = await this.redis.get(chaveConta(chave));
    return valor !== null && Number(valor) >= regra.maximo;
  }

  async registrarFalha(chave: string, regra: RegraFalhasLogin): Promise<void> {
    const redisChave = chaveConta(chave);
    const resultados = await this.redis
      .multi()
      .incr(redisChave)
      .expire(redisChave, regra.janelaSegundos, 'NX')
      .exec();
    const contagem = Number(resultados?.[0]?.[1] ?? 0);
    if (contagem >= regra.maximo) {
      await this.redis.expire(redisChave, regra.bloqueioSegundos);
    }
  }

  async zerar(chave: string): Promise<void> {
    await this.redis.del(chaveConta(chave));
  }
}
