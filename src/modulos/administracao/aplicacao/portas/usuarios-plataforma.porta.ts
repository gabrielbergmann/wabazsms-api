import type { AtorPlataforma } from '../ator-plataforma';
import type { Pagina, PerfilPlataforma, StatusUsuarioPlataforma } from '../contratos-plataforma';

export const USUARIOS_PLATAFORMA = Symbol('USUARIOS_PLATAFORMA');

/** Usuário sem hash de senha nem segredo de 2FA; o documento é mascarado por quem expõe. */
export interface UsuarioPlataforma {
  id: string;
  nome: string;
  email: string;
  documento: { tipo: 'CPF' | 'CNPJ'; numero: string } | null;
  emailConfirmado: boolean;
  doisFatoresAtivo: boolean;
  status: StatusUsuarioPlataforma;
  perfilPlataforma: PerfilPlataforma | null;
  ultimoLoginEm: Date | null;
  bloqueadoEm: Date | null;
  bloqueioMotivo: string | null;
  criadoEm: Date;
}

export interface FiltroUsuariosPlataforma {
  busca?: string;
  status?: StatusUsuarioPlataforma;
  perfilPlataforma?: PerfilPlataforma;
  pagina: number;
  tamanho: number;
}

export interface EntradaBloqueioUsuario {
  usuarioId: string;
  motivo: string;
  ator: AtorPlataforma;
}

/** Usuários e bloqueio pelos casos de uso exportados da 002. */
export interface UsuariosPlataformaPorta {
  listar(filtro: FiltroUsuariosPlataforma): Promise<Pagina<UsuarioPlataforma>>;
  /** `null` quando o usuário não existe. */
  obter(usuarioId: string): Promise<UsuarioPlataforma | null>;
  /**
   * A 002 recusa o próprio autor e perfis de plataforma (`PLATAFORMA_USUARIO_PROTEGIDO`), audita
   * `plataforma.usuario_bloqueado` e encerra as sessões. `false` quando não existe.
   */
  bloquear(entrada: EntradaBloqueioUsuario): Promise<boolean>;
  /** A 002 audita `plataforma.usuario_desbloqueado`; `false` quando não existe. */
  desbloquear(entrada: EntradaBloqueioUsuario): Promise<boolean>;
}
