import type { Documento } from '../../../../compartilhado/dominio/documento.valor';
import type { PerfilPlataforma, StatusUsuario, Usuario } from '../../dominio/usuario.entidade';

/**
 * Usuário visto pela plataforma (spec 010, RF16): sem hash de senha nem segredo de 2FA; o
 * documento sai inteiro daqui e é mascarado por quem expõe (RNF04).
 */
export interface UsuarioPlataforma {
  id: string;
  nome: string;
  email: string;
  documento: Documento | null;
  emailConfirmado: boolean;
  doisFatoresAtivo: boolean;
  status: StatusUsuario;
  perfilPlataforma: PerfilPlataforma | null;
  ultimoLoginEm: Date | null;
  bloqueadoEm: Date | null;
  bloqueioMotivo: string | null;
  criadoEm: Date;
}

export function usuarioPlataforma(usuario: Usuario, doisFatoresAtivo: boolean): UsuarioPlataforma {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    documento: usuario.documento,
    emailConfirmado: usuario.ehEmailConfirmado(),
    doisFatoresAtivo,
    status: usuario.status,
    perfilPlataforma: usuario.perfilPlataforma,
    ultimoLoginEm: usuario.ultimoLoginEm,
    bloqueadoEm: usuario.bloqueadoEm,
    bloqueioMotivo: usuario.bloqueioMotivo,
    criadoEm: usuario.criadoEm,
  };
}
