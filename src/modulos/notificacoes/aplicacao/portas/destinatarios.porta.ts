import type { PermissaoOrganizacao } from '../../../../compartilhado/dominio/permissoes';

export const DESTINATARIOS_PORTA = Symbol('DESTINATARIOS_PORTA');

/** Resolve destinatários pelos módulos organizacoes e identidade (spec 003, fluxo 7). */
export interface DestinatariosPorta {
  /** Usuários dos membros `ATIVO` cujo perfil tem a permissão. */
  comPermissao(organizacaoId: string, permissao: PermissaoOrganizacao): Promise<string[]>;
  /** Usuários `ATIVO` com o perfil da plataforma. */
  comPerfilPlataforma(perfil: 'SUPER_ADMIN' | 'SUPORTE'): Promise<string[]>;
  /** Dos ids, só os de membros `ATIVO` na organização. */
  membrosAtivos(organizacaoId: string, usuarioIds: readonly string[]): Promise<string[]>;
  /** Dos ids, só os de usuários `ATIVO`. */
  usuariosAtivos(usuarioIds: readonly string[]): Promise<string[]>;
}
