import type { Membro, PerfilMembro, StatusMembro } from '../../dominio/membro.entidade';
import type { StatusOrganizacao } from '../../dominio/organizacao.entidade';

export const MEMBRO_REPOSITORIO = Symbol('MEMBRO_REPOSITORIO');

export interface VinculoAtivo {
  organizacaoId: string;
  nome: string;
  perfil: PerfilMembro;
  status: StatusOrganizacao;
}

/** Membro e organização lidos numa só consulta (guarda de permissão, RNF01 da spec 003). */
export interface AcessoMembro {
  perfil: PerfilMembro;
  statusMembro: StatusMembro;
  statusOrganizacao: StatusOrganizacao;
}

export interface FiltroMembros {
  organizacaoId: string;
  pagina: number;
  tamanho: number;
  status?: StatusMembro;
  perfil?: PerfilMembro;
}

export interface MembroRepositorio {
  inserir(membro: Membro): Promise<void>;
  /**
   * Vínculos ativos do usuário, na ordem de preferência para a organização ativa (RF25):
   * `ultimo_acesso_em` mais recente primeiro; sem acesso registrado, o vínculo mais antigo.
   */
  listarAtivosDoUsuario(usuarioId: string): Promise<VinculoAtivo[]>;
  buscarPorId(organizacaoId: string, id: string): Promise<Membro | null>;
  buscarDoUsuario(organizacaoId: string, usuarioId: string): Promise<Membro | null>;
  buscarAcesso(organizacaoId: string, usuarioId: string): Promise<AcessoMembro | null>;
  /** Mais antigos primeiro. */
  listar(filtro: FiltroMembros): Promise<{ itens: Membro[]; total: number }>;
  /** Membros `ATIVO` com um dos perfis (todos, sem paginação). */
  listarAtivosComPerfis(organizacaoId: string, perfis: readonly PerfilMembro[]): Promise<Membro[]>;
  salvar(membro: Membro): Promise<void>;
  remover(membro: Membro): Promise<void>;
}
