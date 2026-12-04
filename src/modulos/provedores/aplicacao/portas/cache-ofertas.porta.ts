import type { Moeda } from '../../../../compartilhado/dominio/dinheiro';
import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import type { TaxaEntrega } from '../../dominio/taxa-entrega';

export const CACHE_OFERTAS = Symbol('CACHE_OFERTAS');

/** Oferta guardada no cache (RF05): custos na moeda do fornecedor e em reais, com a cotação. */
export interface OfertaEmCache {
  disponivel: boolean;
  quantidade: number | null;
  custoCentavos: bigint;
  moeda: Moeda;
  custoBrlCentavos: bigint;
  custoPremiumCentavos: bigint | null;
  custoPremiumBrlCentavos: bigint | null;
  /** Cotação usada em micro-unidades; `null` quando o fornecedor cobra em real. */
  cotacaoMicro: bigint | null;
  atualizadaEm: Date;
}

/** Cache de ofertas e taxas por provedor (Redis, TTL curto). O roteador só lê daqui (RF06). */
export interface CacheOfertasPorta {
  gravarOferta(codigo: CodigoProvedor, oferta: OfertaEmCache, ttlSegundos: number): Promise<void>;
  gravarTaxa(codigo: CodigoProvedor, taxa: TaxaEntrega, ttlSegundos: number): Promise<void>;
  lerOfertas(codigos: readonly CodigoProvedor[]): Promise<Map<CodigoProvedor, OfertaEmCache>>;
  lerTaxas(codigos: readonly CodigoProvedor[]): Promise<Map<CodigoProvedor, TaxaEntrega>>;
}
