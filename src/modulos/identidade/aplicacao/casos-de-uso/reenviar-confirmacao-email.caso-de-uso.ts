import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  LIMITADOR_REQUISICOES,
  type LimitadorRequisicoes,
} from '../../../../compartilhado/aplicacao/limitador-requisicoes.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import {
  JANELA_REENVIO_SEGUNDOS,
  OPCOES_IDENTIDADE,
  type OpcoesIdentidade,
  urlDoApp,
} from '../opcoes-identidade';
import {
  EMAIL_TRANSACIONAL,
  type EmailTransacionalPorta,
} from '../portas/email-transacional.porta';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import {
  TOKEN_VERIFICACAO_REPOSITORIO,
  type TokenVerificacaoRepositorio,
} from '../portas/token-verificacao.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';

/** Reenvio do e-mail de confirmação, até 3 por hora por usuário (RF10 da spec 002). */
@Injectable()
export class ReenviarConfirmacaoEmailCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(TOKEN_VERIFICACAO_REPOSITORIO) private readonly tokens: TokenVerificacaoRepositorio,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(LIMITADOR_REQUISICOES) private readonly limitador: LimitadorRequisicoes,
    @Inject(EMAIL_TRANSACIONAL) private readonly emails: EmailTransacionalPorta,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
  ) {}

  async executar(entrada: { usuarioId: string }): Promise<void> {
    const usuario = await this.usuarios.buscarPorId(entrada.usuarioId);
    if (usuario === null) throw IdentidadeErros.naoAutenticado();
    if (usuario.ehEmailConfirmado()) throw IdentidadeErros.emailJaConfirmado();

    const limite = await this.limitador.consumir(
      `reenvio-confirmacao:${usuario.id}`,
      this.opcoes.reenvioConfirmacaoPorHora,
      JANELA_REENVIO_SEGUNDOS,
    );
    if (!limite.permitido) throw IdentidadeErros.limiteReenvio();

    const { token, hash } = this.geradorToken.gerar();
    const id = this.geradorId.gerar();
    await this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      await this.tokens.invalidarPendentes(usuario.id, 'CONFIRMACAO_EMAIL', agora);
      await this.tokens.inserir({
        id,
        usuarioId: usuario.id,
        tipo: 'CONFIRMACAO_EMAIL',
        hash,
        expiraEm: new Date(agora.getTime() + this.opcoes.confirmacaoEmailValidadeSegundos * 1000),
        usadoEm: null,
        criadoEm: agora,
      });
    });

    await this.emails.enfileirar({
      modelo: 'CONFIRMACAO_EMAIL',
      para: usuario.email,
      idAssunto: id,
      nome: usuario.nome,
      link: urlDoApp(this.opcoes.appUrl, `/confirmar-email?token=${encodeURIComponent(token)}`),
    });
  }
}
