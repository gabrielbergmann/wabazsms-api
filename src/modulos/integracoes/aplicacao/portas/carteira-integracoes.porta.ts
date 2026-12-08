import type { SaldoPublico } from '../contratos-publicos';

export const CARTEIRA_INTEGRACOES = Symbol('CARTEIRA_INTEGRACOES');

/** Saldo da organização pelo caso de uso da 004. */
export interface CarteiraIntegracoesPorta {
  saldo(organizacaoId: string): Promise<SaldoPublico>;
}
