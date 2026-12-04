import type { Convite, SituacaoConvite } from '../../dominio/convite.entidade';
import type { PerfilMembro } from '../../dominio/membro.entidade';
import type { UsuariosPorta } from '../portas/usuarios.porta';

/** Contrato `Convite` da spec 003 (sem token). */
export interface ConviteVisao {
  id: string;
  email: string;
  perfil: PerfilMembro;
  situacao: SituacaoConvite;
  convidadoPor: { usuarioId: string; nome: string };
  expiraEm: Date;
  ultimoEnvioEm: Date;
  envios: number;
  aceitoEm: Date | null;
  criadoEm: Date;
}

function paraVisao(convite: Convite, nomeConvidante: string, agora: Date): ConviteVisao {
  const props = convite.paraProps();
  return {
    id: props.id,
    email: props.email,
    perfil: props.perfil,
    situacao: convite.situacao(agora),
    convidadoPor: { usuarioId: props.convidadoPorUsuarioId, nome: nomeConvidante },
    expiraEm: props.expiraEm,
    ultimoEnvioEm: props.ultimoEnvioEm,
    envios: props.envios,
    aceitoEm: props.aceitoEm,
    criadoEm: props.criadoEm,
  };
}

export async function montarVisoesConvite(
  convites: readonly Convite[],
  usuarios: UsuariosPorta,
  agora: Date,
): Promise<ConviteVisao[]> {
  const autores = await usuarios.buscarPorIds(
    convites.map((convite) => convite.paraProps().convidadoPorUsuarioId),
  );
  const nomes = new Map(autores.map((usuario) => [usuario.id, usuario.nome]));
  return convites.map((convite) =>
    paraVisao(convite, nomes.get(convite.paraProps().convidadoPorUsuarioId) ?? '', agora),
  );
}

export async function montarVisaoConvite(
  convite: Convite,
  usuarios: UsuariosPorta,
  agora: Date,
): Promise<ConviteVisao> {
  const [autor] = await usuarios.buscarPorIds([convite.paraProps().convidadoPorUsuarioId]);
  return paraVisao(convite, autor?.nome ?? '', agora);
}
