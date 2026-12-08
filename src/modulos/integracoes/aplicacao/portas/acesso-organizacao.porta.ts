export const ACESSO_ORGANIZACAO = Symbol('ACESSO_ORGANIZACAO');

/** Situação da organização e do criador da chave (003/010), para o RF09 (ADR-003). */
export interface AcessoOrganizacaoPorta {
  organizacaoBloqueada(organizacaoId: string): Promise<boolean>;
  ehAdminAtivo(organizacaoId: string, usuarioId: string): Promise<boolean>;
}
