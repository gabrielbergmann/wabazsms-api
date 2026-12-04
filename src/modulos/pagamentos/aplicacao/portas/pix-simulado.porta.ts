import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';

export const PIX_SIMULADO = Symbol('PIX_SIMULADO');

/** Estado do Pix simulado (Redis `pix-simulado:<referencia>`, ADR-010). */
export interface PixSimuladoPorta {
  /** Marca a cobrança como paga com o valor dado; `false` se ela não existe (TTL vencido). */
  pagar(referenciaGateway: string, valorPago: Dinheiro): Promise<boolean>;
}
