import type { PerfilPlataforma, StatusUsuario, Usuario } from '../../dominio/usuario.entidade';

export const USUARIO_REPOSITORIO = Symbol('USUARIO_REPOSITORIO');

/** Filtros da listagem da plataforma (spec 010, RF16). */
export interface FiltroUsuariosPlataforma {
  /** Parte do nome ou do e-mail, sem diferenciar maiúsculas. */
  busca?: string;
  status?: StatusUsuario;
  perfilPlataforma?: PerfilPlataforma;
  pagina: number;
  tamanho: number;
}

export interface UsuarioRepositorio {
  buscarPorId(id: string): Promise<Usuario | null>;
  /** Busca com a linha bloqueada (`FOR UPDATE`), dentro de transação. */
  buscarPorIdComBloqueio(id: string): Promise<Usuario | null>;
  buscarPorIds(ids: readonly string[]): Promise<Usuario[]>;
  buscarPorEmail(email: string): Promise<Usuario | null>;
  /** Usuários `ATIVO` com o perfil de plataforma (notificações da plataforma, spec 003). */
  listarAtivosPorPerfilPlataforma(perfil: PerfilPlataforma): Promise<Usuario[]>;
  /** Mais novos primeiro (spec 010, RF16). */
  listarPlataforma(filtro: FiltroUsuariosPlataforma): Promise<{ itens: Usuario[]; total: number }>;
  /** Lança `IDENTIDADE_EMAIL_JA_CADASTRADO` se o e-mail já existir (restrição única). */
  inserir(usuario: Usuario): Promise<void>;
  salvar(usuario: Usuario): Promise<void>;
}
