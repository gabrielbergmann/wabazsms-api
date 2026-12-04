import type { Membro, PerfilMembro, StatusMembro } from '../../dominio/membro.entidade';
import type { MembroRepositorio } from '../portas/membro.repositorio';
import type { UsuarioDaEquipe, UsuariosPorta } from '../portas/usuarios.porta';

/** Contrato `Membro` da spec 003. */
export interface MembroVisao {
  id: string;
  usuarioId: string;
  nome: string;
  email: string;
  perfil: PerfilMembro;
  status: StatusMembro;
  ultimoAcessoEm: Date | null;
  criadoEm: Date;
  /** É o usuário da sessão. */
  voce: boolean;
}

function paraVisao(
  membro: Membro,
  usuario: UsuarioDaEquipe | undefined,
  usuarioIdAtual: string,
): MembroVisao {
  const props = membro.paraProps();
  return {
    id: props.id,
    usuarioId: props.usuarioId,
    nome: usuario?.nome ?? '',
    email: usuario?.email ?? '',
    perfil: props.perfil,
    status: props.status,
    ultimoAcessoEm: props.ultimoAcessoEm,
    criadoEm: props.criadoEm,
    voce: props.usuarioId === usuarioIdAtual,
  };
}

/** Junta os membros com nome e e-mail do módulo identidade. */
export async function montarVisoes(
  membros: readonly Membro[],
  usuarios: UsuariosPorta,
  usuarioIdAtual: string,
): Promise<MembroVisao[]> {
  const encontrados = await usuarios.buscarPorIds(membros.map((membro) => membro.usuarioId));
  const porId = new Map(encontrados.map((usuario) => [usuario.id, usuario]));
  return membros.map((membro) => paraVisao(membro, porId.get(membro.usuarioId), usuarioIdAtual));
}

export async function montarVisao(
  membro: Membro,
  usuarios: UsuariosPorta,
  usuarioIdAtual: string,
): Promise<MembroVisao> {
  const [usuario] = await usuarios.buscarPorIds([membro.usuarioId]);
  return paraVisao(membro, usuario, usuarioIdAtual);
}

/**
 * Ids dos membros `ADMIN` `ATIVO` cujo usuário também está `ATIVO` (RF14). Chame com a linha da
 * organização bloqueada.
 */
export async function adminsAtivos(
  membros: MembroRepositorio,
  usuarios: UsuariosPorta,
  organizacaoId: string,
): Promise<string[]> {
  const admins = await membros.listarAtivosComPerfis(organizacaoId, ['ADMIN']);
  const ativos = new Set(
    (await usuarios.buscarPorIds(admins.map((membro) => membro.usuarioId)))
      .filter((usuario) => usuario.status === 'ATIVO')
      .map((usuario) => usuario.id),
  );
  return admins.filter((membro) => ativos.has(membro.usuarioId)).map((membro) => membro.id);
}
