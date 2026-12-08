import type { Organizacao, StatusOrganizacao } from '../../dominio/organizacao.entidade';

export const ORGANIZACAO_REPOSITORIO = Symbol('ORGANIZACAO_REPOSITORIO');

/** Filtros da listagem da plataforma (spec 010, RF15). */
export interface FiltroOrganizacoesPlataforma {
  /**
   * Parte do nome ou do e-mail de contato (sem diferenciar maiúsculas) ou, se tiver dígitos,
   * o documento igual aos dígitos informados.
   */
  busca?: string;
  status?: StatusOrganizacao;
  pagina: number;
  tamanho: number;
}

export interface OrganizacaoRepositorio {
  inserir(organizacao: Organizacao): Promise<void>;
  buscarPorId(id: string): Promise<Organizacao | null>;
  /** As que existirem entre os ids, em qualquer ordem (spec 010, nomes nas listagens). */
  buscarPorIds(ids: readonly string[]): Promise<Organizacao[]>;
  /**
   * Busca com a linha bloqueada (`SELECT ... FOR UPDATE`), dentro de transação. Serializa as
   * ações que mexem na equipe da organização (ADR-006 da spec 003).
   */
  bloquear(id: string): Promise<Organizacao | null>;
  salvar(organizacao: Organizacao): Promise<void>;
  /** Mais novas primeiro (spec 010, RF15). */
  listarPlataforma(
    filtro: FiltroOrganizacoesPlataforma,
  ): Promise<{ itens: Organizacao[]; total: number }>;
}
