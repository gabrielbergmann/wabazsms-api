import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { ArmazenamentoPixSimulado, CobrancaSimulada } from './pix-simulado.adaptador';

const TTL_SEGUNDOS = 24 * 60 * 60;

const esquema = z.object({
  situacao: z.enum(['AGUARDANDO', 'PAGA']),
  valorCentavos: z.number().int(),
  valorPagoCentavos: z.number().int().nullable(),
  expiraEmMs: z.number(),
});

/** Estado do Pix simulado no Redis (`pix-simulado:<referencia>`, 24 h; ADR-010). */
@Injectable()
export class ArmazenamentoPixSimuladoRedis implements ArmazenamentoPixSimulado {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async gravar(referencia: string, cobranca: CobrancaSimulada): Promise<void> {
    await this.redis.set(this.chave(referencia), JSON.stringify(cobranca), 'EX', TTL_SEGUNDOS);
  }

  async ler(referencia: string): Promise<CobrancaSimulada | null> {
    const bruto = await this.redis.get(this.chave(referencia));
    if (bruto === null) return null;
    const lido = esquema.safeParse(JSON.parse(bruto));
    return lido.success ? lido.data : null;
  }

  private chave(referencia: string): string {
    return `pix-simulado:${referencia}`;
  }
}
