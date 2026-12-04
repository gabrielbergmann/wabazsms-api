import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { CacheOfertasPorta, OfertaEmCache } from '../../aplicacao/portas/cache-ofertas.porta';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import type { TaxaEntrega } from '../../dominio/taxa-entrega';

const centavos = z
  .string()
  .regex(/^-?\d+$/)
  .transform(BigInt);

const esquemaOferta = z.object({
  disponivel: z.boolean(),
  quantidade: z.number().nullable(),
  custoCentavos: centavos,
  moeda: z.enum(['BRL', 'USD']),
  custoBrlCentavos: centavos,
  custoPremiumCentavos: centavos.nullable(),
  custoPremiumBrlCentavos: centavos.nullable(),
  cotacaoMicro: centavos.nullable(),
  atualizadaEm: z.iso.datetime().transform((valor) => new Date(valor)),
});

const esquemaTaxa = z.object({
  percentual: z.number(),
  amostra: z.number(),
  origem: z.enum(['MEDIDA', 'DECLARADA', 'PADRAO']),
});

/**
 * Cache de ofertas e taxas no Redis (RF05): `provedores:ofertas:<codigo>` e
 * `provedores:taxa:<codigo>`, JSON com `bigint` em texto, TTL curto (60 s).
 */
@Injectable()
export class CacheOfertasRedis implements CacheOfertasPorta {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async gravarOferta(
    codigo: CodigoProvedor,
    oferta: OfertaEmCache,
    ttlSegundos: number,
  ): Promise<void> {
    const texto = JSON.stringify({
      ...oferta,
      custoCentavos: oferta.custoCentavos.toString(),
      custoBrlCentavos: oferta.custoBrlCentavos.toString(),
      custoPremiumCentavos: oferta.custoPremiumCentavos?.toString() ?? null,
      custoPremiumBrlCentavos: oferta.custoPremiumBrlCentavos?.toString() ?? null,
      cotacaoMicro: oferta.cotacaoMicro?.toString() ?? null,
      atualizadaEm: oferta.atualizadaEm.toISOString(),
    });
    await this.redis.set(`provedores:ofertas:${codigo}`, texto, 'EX', ttlSegundos);
  }

  async gravarTaxa(codigo: CodigoProvedor, taxa: TaxaEntrega, ttlSegundos: number): Promise<void> {
    await this.redis.set(`provedores:taxa:${codigo}`, JSON.stringify(taxa), 'EX', ttlSegundos);
  }

  async lerOfertas(
    codigos: readonly CodigoProvedor[],
  ): Promise<Map<CodigoProvedor, OfertaEmCache>> {
    return this.lerVarios(codigos, 'ofertas', esquemaOferta);
  }

  async lerTaxas(codigos: readonly CodigoProvedor[]): Promise<Map<CodigoProvedor, TaxaEntrega>> {
    return this.lerVarios(codigos, 'taxa', esquemaTaxa);
  }

  private async lerVarios<T>(
    codigos: readonly CodigoProvedor[],
    tipo: 'ofertas' | 'taxa',
    esquema: z.ZodType<T>,
  ): Promise<Map<CodigoProvedor, T>> {
    const resultado = new Map<CodigoProvedor, T>();
    if (codigos.length === 0) return resultado;
    const valores = await this.redis.mget(codigos.map((codigo) => `provedores:${tipo}:${codigo}`));
    codigos.forEach((codigo, indice) => {
      const bruto = valores[indice];
      if (bruto === null || bruto === undefined) return;
      const lido = esquema.safeParse(JSON.parse(bruto));
      if (lido.success) resultado.set(codigo, lido.data);
    });
    return resultado;
  }
}
