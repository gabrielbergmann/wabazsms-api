import { Inject, Injectable } from '@nestjs/common';
import { CONVITES, type ConvitesPorta } from '../portas/convites.porta';
import { DefinirOrganizacaoAtivaDaSessaoCasoDeUso } from './definir-organizacao-ativa-da-sessao.caso-de-uso';

/**
 * Usuário autenticado aceita um convite (RF22 e fluxo 5 da spec 003): o módulo organizacoes
 * cria o membro e, depois do commit, a organização do convite vira a ativa da sessão.
 */
@Injectable()
export class AceitarConviteNaSessaoCasoDeUso {
  constructor(
    @Inject(CONVITES) private readonly convites: ConvitesPorta,
    private readonly definirOrganizacaoAtiva: DefinirOrganizacaoAtivaDaSessaoCasoDeUso,
  ) {}

  async executar(entrada: {
    token: string;
    usuarioId: string;
    sessaoId: string;
    ip?: string;
    rastreio?: string;
  }): Promise<void> {
    const { organizacaoId } = await this.convites.aceitar({
      token: entrada.token,
      usuarioId: entrada.usuarioId,
      ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
      ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
    });
    await this.definirOrganizacaoAtiva.executar({
      usuarioId: entrada.usuarioId,
      sessaoId: entrada.sessaoId,
      organizacaoId,
    });
  }
}
