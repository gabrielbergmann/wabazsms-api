import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade, urlDoApp } from '../opcoes-identidade';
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
import { VERIFICADOR_ROBO, type VerificadorRoboPorta } from '../portas/verificador-robo.porta';

/**
 * "Esqueci a senha" (RF36 da spec 002): a resposta é a mesma exista ou não a conta; só a conta
 * ativa recebe o link de uso único (30 min).
 */
@Injectable()
export class SolicitarRedefinicaoSenhaCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(TOKEN_VERIFICACAO_REPOSITORIO) private readonly tokens: TokenVerificacaoRepositorio,
    @Inject(VERIFICADOR_ROBO) private readonly robo: VerificadorRoboPorta,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(EMAIL_TRANSACIONAL) private readonly emails: EmailTransacionalPorta,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
  ) {}

  async executar(entrada: { email: string; tokenTurnstile: string; ip: string }): Promise<void> {
    const roboConfirmado = await this.robo.verificar({
      token: entrada.tokenTurnstile,
      ip: entrada.ip,
      acaoEsperada: 'redefinicao',
    });
    if (!roboConfirmado) throw IdentidadeErros.roboNaoConfirmado();

    const usuario = await this.usuarios.buscarPorEmail(entrada.email.trim().toLowerCase());
    if (usuario?.podeEntrar() !== true) return;

    const { token, hash } = this.geradorToken.gerar();
    const id = this.geradorId.gerar();
    await this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      await this.tokens.invalidarPendentes(usuario.id, 'REDEFINICAO_SENHA', agora);
      await this.tokens.inserir({
        id,
        usuarioId: usuario.id,
        tipo: 'REDEFINICAO_SENHA',
        hash,
        expiraEm: new Date(agora.getTime() + this.opcoes.redefinicaoSenhaValidadeSegundos * 1000),
        usadoEm: null,
        criadoEm: agora,
      });
    });

    await this.emails.enfileirar({
      modelo: 'REDEFINICAO_SENHA',
      para: usuario.email,
      idAssunto: id,
      nome: usuario.nome,
      link: urlDoApp(this.opcoes.appUrl, `/redefinir-senha?token=${encodeURIComponent(token)}`),
    });
  }
}
