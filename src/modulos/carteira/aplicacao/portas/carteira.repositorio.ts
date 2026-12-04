import type { Carteira } from '../../dominio/carteira.entidade';

export const CARTEIRA_REPOSITORIO = Symbol('CARTEIRA_REPOSITORIO');

export interface CarteiraRepositorio {
  /**
   * Cria a carteira se ainda não existe (`idSeNova`), bloqueia a linha (`FOR UPDATE`) e lê os
   * saldos e a sequência do último lançamento depois do bloqueio (RF03, ADR-002). Só dentro de
   * transação.
   */
  obterOuCriarBloqueada(organizacaoId: string, idSeNova: string, agora: Date): Promise<Carteira>;
  /** Leitura sem bloqueio; `null` quando a organização nunca movimentou. */
  obter(organizacaoId: string): Promise<Carteira | null>;
}
