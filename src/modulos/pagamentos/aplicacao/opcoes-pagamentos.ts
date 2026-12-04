import type { AdaptadorPix } from '../dominio/recarga.entidade';

export const OPCOES_PAGAMENTOS = Symbol('OPCOES_PAGAMENTOS');

/** Configuração da recarga (variáveis `PAGAMENTOS_*` e `MERCADO_PAGO_*` da spec 004). */
export interface OpcoesPagamentos {
  /** Adaptador das recargas novas (`PAGAMENTOS_ADAPTADOR`). */
  adaptador: AdaptadorPix;
  webhookToleranciaSegundos: number;
}
