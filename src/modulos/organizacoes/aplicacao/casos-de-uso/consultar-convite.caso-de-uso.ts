import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { PerfilMembro } from '../../dominio/membro.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { CONVITE_REPOSITORIO, type ConviteRepositorio } from '../portas/convite.repositorio';
import { GERADOR_TOKEN_CONVITE, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';

export interface ConviteConsulta {
  organizacaoNome: string;
  perfil: PerfilMembro;
  email: string;
  expiraEm: Date;
  contaExistente: boolean;
}

/**
 * Tela do convite (RF21): dados do convite vigente. Token desconhecido, vencido, aceito ou
 * cancelado dá a mesma resposta, sem dizer o motivo.
 */
@Injectable()
export class ConsultarConviteCasoDeUso {
  constructor(
    @Inject(CONVITE_REPOSITORIO) private readonly convites: ConviteRepositorio,
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
    @Inject(GERADOR_TOKEN_CONVITE) private readonly geradorToken: GeradorTokenPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: { token: string }): Promise<ConviteConsulta> {
    const convite = await this.convites.buscarPorTokenHash(this.geradorToken.hash(entrada.token));
    if (!convite?.estaVigente(this.relogio.agora())) {
      throw OrganizacoesErros.conviteInvalido();
    }
    const organizacao = await this.organizacoes.buscarPorId(convite.organizacaoId);
    if (organizacao === null) throw OrganizacoesErros.conviteInvalido();
    const props = convite.paraProps();
    return {
      organizacaoNome: organizacao.nome,
      perfil: props.perfil,
      email: props.email,
      expiraEm: props.expiraEm,
      contaExistente: (await this.usuarios.buscarPorEmail(props.email)) !== null,
    };
  }
}
