import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { CONVITE_REPOSITORIO, type ConviteRepositorio } from '../portas/convite.repositorio';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';
import { type AtorOrganizacao, autoria } from './ator-organizacao';
import { type ConviteVisao, montarVisaoConvite } from './convite-visao';

/** Cancela um convite pendente (RF19). */
@Injectable()
export class CancelarConviteCasoDeUso {
  constructor(
    @Inject(CONVITE_REPOSITORIO) private readonly convites: ConviteRepositorio,
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar(entrada: { ator: AtorOrganizacao; conviteId: string }): Promise<ConviteVisao> {
    return this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const convite = await this.convites.buscarPorId(
        entrada.ator.organizacaoId,
        entrada.conviteId,
      );
      if (convite === null) throw OrganizacoesErros.conviteNaoEncontrado();
      convite.cancelar(agora);
      await this.convites.salvar(convite);
      await this.auditoria.registrar({
        ...autoria(entrada.ator),
        acao: 'convite.cancelado',
        recursoTipo: 'convite',
        recursoId: convite.id,
      });
      return montarVisaoConvite(convite, this.usuarios, agora);
    });
  }
}
