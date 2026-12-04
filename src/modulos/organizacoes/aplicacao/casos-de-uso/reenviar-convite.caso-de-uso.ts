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
import { OPCOES_ORGANIZACOES, type OpcoesOrganizacoes } from '../opcoes-organizacoes';
import { CONVITE_REPOSITORIO, type ConviteRepositorio } from '../portas/convite.repositorio';
import { GERADOR_TOKEN_CONVITE, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';
import { type AtorOrganizacao, autoria } from './ator-organizacao';
import { type ConviteVisao, montarVisaoConvite } from './convite-visao';
import { EnvioConvite } from './envio-convite';

/** Reenvia um convite pendente com token novo e validade renovada (RF18). */
@Injectable()
export class ReenviarConviteCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
    @Inject(CONVITE_REPOSITORIO) private readonly convites: ConviteRepositorio,
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
    @Inject(GERADOR_TOKEN_CONVITE) private readonly geradorToken: GeradorTokenPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_ORGANIZACOES) private readonly opcoes: OpcoesOrganizacoes,
    private readonly envio: EnvioConvite,
  ) {}

  executar(entrada: { ator: AtorOrganizacao; conviteId: string }): Promise<ConviteVisao> {
    return this.transacao.emTransacao(async () => {
      const { ator } = entrada;
      const agora = this.relogio.agora();
      const organizacao = await this.organizacoes.buscarPorId(ator.organizacaoId);
      const convite = await this.convites.buscarPorId(ator.organizacaoId, entrada.conviteId);
      if (organizacao === null || convite === null) throw OrganizacoesErros.conviteNaoEncontrado();

      const { token, hash } = this.geradorToken.gerar();
      convite.reenviar(hash, agora, {
        validadeSegundos: this.opcoes.conviteValidadeSegundos,
        intervaloMinimoSegundos: this.opcoes.conviteReenvioIntervaloSegundos,
      });
      await this.convites.salvar(convite);
      await this.auditoria.registrar({
        ...autoria(ator),
        acao: 'convite.reenviado',
        recursoTipo: 'convite',
        recursoId: convite.id,
        dados: { envios: convite.envios },
      });
      await this.envio.enviar(convite, token, organizacao.nome, ator.usuarioId);
      return montarVisaoConvite(convite, this.usuarios, agora);
    });
  }
}
