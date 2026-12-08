import type { Dinheiro } from '../../../compartilhado/dominio/dinheiro';

export const OPCOES_ADMINISTRACAO = Symbol('OPCOES_ADMINISTRACAO');

/** Configuração da administração da plataforma (spec 010). */
export interface OpcoesAdministracao {
  /** Teto do valor absoluto de um ajuste manual (`PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS`). */
  ajusteMaximo: Dinheiro;
}
