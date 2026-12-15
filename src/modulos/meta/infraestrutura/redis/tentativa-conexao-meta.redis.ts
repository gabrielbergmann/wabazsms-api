import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type {
  TentativaConexaoMeta,
  TentativaConexaoMetaPorta,
} from '../../aplicacao/portas/tentativa-conexao-meta.porta';

const esquema = z.object({ organizacaoId: z.string().min(1), usuarioId: z.string().min(1) });

function chave(estado: string): string {
  return `meta-conexao:${createHash('sha256').update(estado).digest('hex')}`;
}

/** `state` do login da Meta em `meta-conexao:<sha256>`, de uso único (`GETDEL`). */
@Injectable()
export class TentativaConexaoMetaRedis implements TentativaConexaoMetaPorta {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async criar(tentativa: TentativaConexaoMeta, validadeSegundos: number): Promise<string> {
    const estado = randomBytes(32).toString('base64url');
    await this.redis.set(chave(estado), JSON.stringify(tentativa), 'EX', validadeSegundos);
    return estado;
  }

  async consumir(estado: string): Promise<TentativaConexaoMeta | null> {
    const valor = await this.redis.getdel(chave(estado));
    if (valor === null) return null;
    const lida = esquema.safeParse(JSON.parse(valor));
    return lida.success ? lida.data : null;
  }
}
