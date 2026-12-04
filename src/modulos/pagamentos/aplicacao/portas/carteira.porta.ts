import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';

export const CARTEIRA_PORTA = Symbol('CARTEIRA_PORTA');

/** O que `pagamentos` usa da `carteira` (implementada com os casos de uso exportados). */
export interface CarteiraPorta {
  /** Crédito da recarga (referência `RECARGA`, idempotente); devolve o disponível depois. */
  creditarRecarga(entrada: {
    organizacaoId: string;
    recargaId: string;
    valor: Dinheiro;
  }): Promise<{ saldoDisponivel: Dinheiro }>;
  termosAceitos(usuarioId: string): Promise<boolean>;
}
