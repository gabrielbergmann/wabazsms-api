import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type {
  DesafioSegundoFator,
  DesafioSegundoFatorRepositorio,
} from '../../aplicacao/portas/desafio-segundo-fator.repositorio';

const chaveDesafio = (hash: string): string => `login:desafio:${hash}`;
const chaveIndice = (usuarioId: string): string => `usuario:${usuarioId}:desafios`;

const desafioEsquema = z.object({
  usuarioId: z.string().min(1),
  retorno: z.string().optional(),
  erros: z.coerce.number().int().min(0),
});

/** Desafio de 2FA num HASH do Redis (`HINCRBY` conta os erros sem perder o TTL). */
@Injectable()
export class DesafioSegundoFatorRepositorioRedis implements DesafioSegundoFatorRepositorio {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async criar(
    hashToken: string,
    desafio: DesafioSegundoFator,
    segundosDeVida: number,
  ): Promise<void> {
    const chave = chaveDesafio(hashToken);
    const indice = chaveIndice(desafio.usuarioId);
    await this.redis
      .multi()
      .hset(chave, {
        usuarioId: desafio.usuarioId,
        erros: desafio.erros,
        ...(desafio.retorno === null ? {} : { retorno: desafio.retorno }),
      })
      .expire(chave, segundosDeVida)
      .sadd(indice, hashToken)
      .expire(indice, segundosDeVida)
      .exec();
  }

  async buscar(hashToken: string): Promise<DesafioSegundoFator | null> {
    const lido = desafioEsquema.safeParse(await this.redis.hgetall(chaveDesafio(hashToken)));
    if (!lido.success) return null;
    return {
      usuarioId: lido.data.usuarioId,
      retorno: lido.data.retorno ?? null,
      erros: lido.data.erros,
    };
  }

  registrarErro(hashToken: string): Promise<number> {
    return this.redis.hincrby(chaveDesafio(hashToken), 'erros', 1);
  }

  async remover(hashToken: string, usuarioId: string): Promise<void> {
    await this.redis
      .multi()
      .del(chaveDesafio(hashToken))
      .srem(chaveIndice(usuarioId), hashToken)
      .exec();
  }

  async removerTodosDoUsuario(usuarioId: string): Promise<void> {
    const indice = chaveIndice(usuarioId);
    const hashes = await this.redis.smembers(indice);
    if (hashes.length > 0) await this.redis.del(...hashes.map(chaveDesafio));
    await this.redis.del(indice);
  }
}
