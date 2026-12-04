import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Convite } from '../../dominio/convite.entidade';
import type { PerfilMembro } from '../../dominio/membro.entidade';
import { OrganizacoesErros } from '../../dominio/organizacoes.erros';
import { OPCOES_ORGANIZACOES, type OpcoesOrganizacoes } from '../opcoes-organizacoes';
import { CONVITE_REPOSITORIO, type ConviteRepositorio } from '../portas/convite.repositorio';
import { GERADOR_TOKEN_CONVITE, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { MEMBRO_REPOSITORIO, type MembroRepositorio } from '../portas/membro.repositorio';
import {
  ORGANIZACAO_REPOSITORIO,
  type OrganizacaoRepositorio,
} from '../portas/organizacao.repositorio';
import { USUARIOS_PORTA, type UsuariosPorta } from '../portas/usuarios.porta';
import { type AtorOrganizacao, autoria } from './ator-organizacao';
import { type ConviteVisao, montarVisaoConvite } from './convite-visao';
import { EnvioConvite } from './envio-convite';

/**
 * Admin convida um e-mail com um perfil (RF16, RF17; fluxo 4 da spec 003). Guarda só o hash do
 * token e enfileira o e-mail `CONVITE` depois do commit.
 */
@Injectable()
export class CriarConviteCasoDeUso {
  constructor(
    @Inject(ORGANIZACAO_REPOSITORIO) private readonly organizacoes: OrganizacaoRepositorio,
    @Inject(MEMBRO_REPOSITORIO) private readonly membros: MembroRepositorio,
    @Inject(CONVITE_REPOSITORIO) private readonly convites: ConviteRepositorio,
    @Inject(USUARIOS_PORTA) private readonly usuarios: UsuariosPorta,
    @Inject(GERADOR_TOKEN_CONVITE) private readonly geradorToken: GeradorTokenPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_ORGANIZACOES) private readonly opcoes: OpcoesOrganizacoes,
    private readonly envio: EnvioConvite,
  ) {}

  executar(entrada: {
    ator: AtorOrganizacao;
    email: string;
    perfil: PerfilMembro;
  }): Promise<ConviteVisao> {
    return this.transacao.emTransacao(async () => {
      const { ator } = entrada;
      const agora = this.relogio.agora();
      const organizacao = await this.organizacoes.bloquear(ator.organizacaoId);
      if (organizacao === null) throw OrganizacoesErros.organizacaoNaoEncontrada();
      const email = entrada.email.trim().toLowerCase();

      const conta = await this.usuarios.buscarPorEmail(email);
      if (
        conta !== null &&
        (await this.membros.buscarDoUsuario(organizacao.id, conta.id)) !== null
      ) {
        throw OrganizacoesErros.conviteJaMembro();
      }
      for (const pendente of await this.convites.listarPendentesDoEmail(organizacao.id, email)) {
        if (pendente.estaVigente(agora)) throw OrganizacoesErros.convitePendenteExistente();
        pendente.cancelar(agora);
        await this.convites.salvar(pendente);
      }
      const pendentes = await this.convites.contarPendentesVigentes(organizacao.id, agora);
      if (pendentes >= this.opcoes.convitesPendentesMaximo) {
        throw OrganizacoesErros.limiteConvites(this.opcoes.convitesPendentesMaximo);
      }

      const { token, hash } = this.geradorToken.gerar();
      const convite = Convite.criar({
        id: this.geradorId.gerar(),
        organizacaoId: organizacao.id,
        email,
        perfil: entrada.perfil,
        tokenHash: hash,
        convidadoPorUsuarioId: ator.usuarioId,
        validadeSegundos: this.opcoes.conviteValidadeSegundos,
        agora,
      });
      await this.convites.inserir(convite);
      await this.auditoria.registrar({
        ...autoria(ator),
        acao: 'convite.criado',
        recursoTipo: 'convite',
        recursoId: convite.id,
        dados: { email, perfil: entrada.perfil },
      });
      await this.envio.enviar(convite, token, organizacao.nome, ator.usuarioId);
      return montarVisaoConvite(convite, this.usuarios, agora);
    });
  }
}
