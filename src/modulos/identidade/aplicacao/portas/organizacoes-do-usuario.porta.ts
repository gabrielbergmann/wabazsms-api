import type {
  PermissaoOrganizacao,
  PermissaoPlataforma,
} from '../../../../compartilhado/dominio/permissoes';

export const ORGANIZACOES_DO_USUARIO = Symbol('ORGANIZACOES_DO_USUARIO');

export type PerfilNaOrganizacao = 'ADMIN' | 'OPERADOR' | 'FINANCEIRO';

export interface OrganizacaoDoUsuario {
  id: string;
  nome: string;
  perfil: PerfilNaOrganizacao;
  status: 'ATIVA' | 'BLOQUEADA';
}

/**
 * Organizações em que o usuário é membro ativo, já na ordem de preferência para virar a ativa
 * (acesso mais recente; sem acesso registrado, a mais antiga).
 */
export interface OrganizacoesDoUsuarioPorta {
  listar(usuarioId: string): Promise<OrganizacaoDoUsuario[]>;
  /**
   * Permissões utilizáveis na organização ativa e na plataforma (RF06 da spec 003). Organização
   * bloqueada ou membro inativo dão lista vazia.
   */
  acesso(entrada: EntradaAcesso): Promise<AcessoNaSessao>;
  /**
   * Confere o vínculo `ATIVO` e grava o último acesso (troca de organização, RF07 da spec 003);
   * sem vínculo ativo, `ORGANIZACAO_NAO_ENCONTRADA`.
   */
  registrarAcesso(usuarioId: string, organizacaoId: string): Promise<void>;
}

export interface EntradaAcesso {
  usuarioId: string;
  organizacaoId: string | null;
  perfilPlataforma: 'SUPER_ADMIN' | 'SUPORTE' | null;
  doisFatoresAtivo: boolean;
  segundoFatorVerificado: boolean;
}

export interface AcessoNaSessao {
  permissoes: PermissaoOrganizacao[];
  exigeSegundoFator: boolean;
  permissoesPlataforma: PermissaoPlataforma[];
}
