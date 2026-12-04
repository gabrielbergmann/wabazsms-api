import type { PerfilPlataforma, Usuario } from '../../dominio/usuario.entidade';

export const USUARIO_REPOSITORIO = Symbol('USUARIO_REPOSITORIO');

export interface UsuarioRepositorio {
  buscarPorId(id: string): Promise<Usuario | null>;
  /** Busca com a linha bloqueada (`FOR UPDATE`), dentro de transação. */
  buscarPorIdComBloqueio(id: string): Promise<Usuario | null>;
  buscarPorIds(ids: readonly string[]): Promise<Usuario[]>;
  buscarPorEmail(email: string): Promise<Usuario | null>;
  /** Usuários `ATIVO` com o perfil de plataforma (notificações da plataforma, spec 003). */
  listarAtivosPorPerfilPlataforma(perfil: PerfilPlataforma): Promise<Usuario[]>;
  /** Lança `IDENTIDADE_EMAIL_JA_CADASTRADO` se o e-mail já existir (restrição única). */
  inserir(usuario: Usuario): Promise<void>;
  salvar(usuario: Usuario): Promise<void>;
}
