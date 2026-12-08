import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';

export const CARTEIRA_LANDINGS = Symbol('CARTEIRA_LANDINGS');

export interface CobrancaLanding {
  organizacaoId: string;
  /** Referência `{ LANDING_PUBLICACAO, publicacaoId }` (ADR-006). */
  publicacaoId: string;
  valor: Dinheiro;
  usuarioId: string;
  descricao: string;
}

/**
 * Cobrança direta da carteira (004), na transação de quem chama. Saldo insuficiente:
 * `CARTEIRA_SALDO_INSUFICIENTE` com `faltaCentavos`.
 */
export interface CarteiraLandingsPorta {
  cobrar(cobranca: CobrancaLanding): Promise<void>;
}
