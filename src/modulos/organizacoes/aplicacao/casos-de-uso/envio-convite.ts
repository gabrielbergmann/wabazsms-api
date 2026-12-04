import { Inject, Injectable } from '@nestjs/common';
import type { Convite } from '../../dominio/convite.entidade';
import { OPCOES_ORGANIZACOES, type OpcoesOrganizacoes } from '../opcoes-organizacoes';
import { EMAIL_CONVITE, type EmailConvitePorta } from '../portas/email-convite.porta';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';

/** Monta e enfileira o e-mail `CONVITE` (criar e reenviar). O token só existe no link. */
@Injectable()
export class EnvioConvite {
  constructor(
    @Inject(EMAIL_CONVITE) private readonly emails: EmailConvitePorta,
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
    @Inject(OPCOES_ORGANIZACOES) private readonly opcoes: OpcoesOrganizacoes,
  ) {}

  async enviar(
    convite: Convite,
    token: string,
    organizacao: string,
    convidadoPorUsuarioId: string,
  ): Promise<void> {
    const [convidante] = await this.usuarios.buscarPorIds([convidadoPorUsuarioId]);
    const link = new URL('/convites/aceitar', this.opcoes.appUrl);
    link.searchParams.set('token', token);
    const props = convite.paraProps();
    await this.emails.enfileirar({
      conviteId: props.id,
      envios: props.envios,
      para: props.email,
      convidadoPor: convidante?.nome ?? 'A equipe',
      organizacao,
      perfil: props.perfil,
      expiraEm: props.expiraEm,
      link: link.toString(),
    });
  }
}
