import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type {
  TentativaOidc,
  TentativaOidcRepositorio,
} from '../../aplicacao/portas/tentativa-oidc.repositorio';

const chave = (id: string): string => `oauth:google:${id}`;

const tentativaEsquema = z.object({
  codeVerifier: z.string().min(1),
  state: z.string().min(1),
  nonce: z.string().min(1),
  retorno: z.string().min(1),
});

/** Tentativa de login com Google, de uso único (`GETDEL`). */
@Injectable()
export class TentativaOidcRepositorioRedis implements TentativaOidcRepositorio {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async salvar(id: string, tentativa: TentativaOidc, segundosDeVida: number): Promise<void> {
    await this.redis.set(chave(id), JSON.stringify(tentativa), 'EX', segundosDeVida);
  }

  async consumir(id: string): Promise<TentativaOidc | null> {
    const valor = await this.redis.getdel(chave(id));
    if (valor === null) return null;
    const lido = tentativaEsquema.safeParse(JSON.parse(valor));
    return lido.success ? lido.data : null;
  }
}
