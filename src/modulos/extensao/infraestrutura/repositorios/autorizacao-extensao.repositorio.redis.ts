import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { AutorizacaoExtensaoRepositorio } from '../../aplicacao/portas/autorizacao-extensao.repositorio';
import type { AutorizacaoExtensao } from '../../dominio/autorizacao-extensao';

const chave = (hash: string): string => `extensao:autorizacao:${hash}`;

const autorizacaoEsquema = z.object({
  extensaoId: z.string().min(1),
  desafio: z.string().min(1),
  usuarioId: z.string().min(1),
  sessaoId: z.string().min(1),
  organizacaoId: z.string().min(1),
  doisFatoresAtivo: z.boolean(),
  segundoFatorVerificado: z.boolean(),
});

/** Código de autorização de uso único (`GETDEL`), guardado só pelo hash (RNF01 e RNF05). */
@Injectable()
export class AutorizacaoExtensaoRepositorioRedis implements AutorizacaoExtensaoRepositorio {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async salvar(
    hashCodigo: string,
    autorizacao: AutorizacaoExtensao,
    segundosDeVida: number,
  ): Promise<void> {
    await this.redis.set(chave(hashCodigo), JSON.stringify(autorizacao), 'EX', segundosDeVida);
  }

  async consumir(hashCodigo: string): Promise<AutorizacaoExtensao | null> {
    const valor = await this.redis.getdel(chave(hashCodigo));
    if (valor === null) return null;
    const lido = autorizacaoEsquema.safeParse(JSON.parse(valor));
    return lido.success ? lido.data : null;
  }
}
