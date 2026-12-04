import type { Organizacao } from '../../dominio/organizacao.entidade';

export const ORGANIZACAO_REPOSITORIO = Symbol('ORGANIZACAO_REPOSITORIO');

export interface OrganizacaoRepositorio {
  inserir(organizacao: Organizacao): Promise<void>;
  buscarPorId(id: string): Promise<Organizacao | null>;
  /**
   * Busca com a linha bloqueada (`SELECT ... FOR UPDATE`), dentro de transação. Serializa as
   * ações que mexem na equipe da organização (ADR-006 da spec 003).
   */
  bloquear(id: string): Promise<Organizacao | null>;
  salvar(organizacao: Organizacao): Promise<void>;
}
