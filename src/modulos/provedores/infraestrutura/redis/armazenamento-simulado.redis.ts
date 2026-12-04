import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { ArmazenamentoSimulado, AtivacaoSimulada } from '../adaptadores/simulado.adaptador';

const TTL_SEGUNDOS = 3600;

const esquema = z.object({
  criadaEmMs: z.number(),
  status: z.enum(['ABERTA', 'CANCELADA', 'CONCLUIDA']),
  codigos: z.array(z.object({ valor: z.string(), disponivelEmMs: z.number() })),
});

/** Estado do provedor Simulado no Redis (`simulado:ativacao:<referencia>`, 1 h). */
@Injectable()
export class ArmazenamentoSimuladoRedis implements ArmazenamentoSimulado {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async gravar(referencia: string, ativacao: AtivacaoSimulada): Promise<void> {
    await this.redis.set(this.chave(referencia), JSON.stringify(ativacao), 'EX', TTL_SEGUNDOS);
  }

  async ler(referencia: string): Promise<AtivacaoSimulada | null> {
    const bruto = await this.redis.get(this.chave(referencia));
    if (bruto === null) return null;
    const lido = esquema.safeParse(JSON.parse(bruto));
    return lido.success ? lido.data : null;
  }

  private chave(referencia: string): string {
    return `simulado:ativacao:${referencia}`;
  }
}
