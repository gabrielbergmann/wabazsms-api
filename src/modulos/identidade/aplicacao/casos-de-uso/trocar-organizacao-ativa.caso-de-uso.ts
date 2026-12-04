import { Inject, Injectable } from '@nestjs/common';
import {
  ORGANIZACOES_DO_USUARIO,
  type OrganizacoesDoUsuarioPorta,
} from '../portas/organizacoes-do-usuario.porta';
import { DefinirOrganizacaoAtivaDaSessaoCasoDeUso } from './definir-organizacao-ativa-da-sessao.caso-de-uso';

/**
 * Troca da organização ativa (RF07 e fluxo 2 da spec 003): confere o vínculo ativo e grava o
 * último acesso pelo módulo organizacoes, depois grava a organização na sessão.
 */
@Injectable()
export class TrocarOrganizacaoAtivaCasoDeUso {
  constructor(
    @Inject(ORGANIZACOES_DO_USUARIO) private readonly organizacoes: OrganizacoesDoUsuarioPorta,
    private readonly definirOrganizacaoAtiva: DefinirOrganizacaoAtivaDaSessaoCasoDeUso,
  ) {}

  async executar(entrada: {
    usuarioId: string;
    sessaoId: string;
    organizacaoId: string;
  }): Promise<void> {
    await this.organizacoes.registrarAcesso(entrada.usuarioId, entrada.organizacaoId);
    await this.definirOrganizacaoAtiva.executar(entrada);
  }
}
