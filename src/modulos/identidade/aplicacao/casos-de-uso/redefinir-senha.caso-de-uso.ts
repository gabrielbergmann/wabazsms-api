import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { Senha } from '../../dominio/senha.valor';
import {
  CONTADOR_FALHAS_LOGIN,
  type ContadorFalhasLoginPorta,
} from '../portas/contador-falhas-login.porta';
import {
  EMAIL_TRANSACIONAL,
  type EmailTransacionalPorta,
} from '../portas/email-transacional.porta';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { HASHER_SENHA, type HasherSenhaPorta } from '../portas/hasher-senha.porta';
import {
  TOKEN_VERIFICACAO_REPOSITORIO,
  type TokenVerificacaoRepositorio,
} from '../portas/token-verificacao.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { tokenEstaValido } from './confirmar-email.caso-de-uso';
import { EncerrarSessoesDoUsuarioCasoDeUso } from './encerrar-sessoes-do-usuario.caso-de-uso';

/**
 * Troca a senha pelo link de redefinição (RF37 da spec 002): invalida o token, encerra todas
 * as sessões e avisa por e-mail (ADR-008).
 */
@Injectable()
export class RedefinirSenhaCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(TOKEN_VERIFICACAO_REPOSITORIO) private readonly tokens: TokenVerificacaoRepositorio,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(HASHER_SENHA) private readonly hasher: HasherSenhaPorta,
    @Inject(CONTADOR_FALHAS_LOGIN) private readonly falhas: ContadorFalhasLoginPorta,
    @Inject(EMAIL_TRANSACIONAL) private readonly emails: EmailTransacionalPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    private readonly encerrarSessoes: EncerrarSessoesDoUsuarioCasoDeUso,
  ) {}

  async executar(entrada: { token: string; novaSenha: string }): Promise<void> {
    const hash = this.geradorToken.hash(entrada.token);
    const { usuario, tokenId } = await this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const token = await this.tokens.buscarPorHashComBloqueio(hash, 'REDEFINICAO_SENHA');
      if (!tokenEstaValido(token, agora)) throw IdentidadeErros.tokenInvalido();
      const encontrado = await this.usuarios.buscarPorIdComBloqueio(token.usuarioId);
      if (encontrado?.podeEntrar() !== true) throw IdentidadeErros.tokenInvalido();

      const senha = Senha.criar(entrada.novaSenha, encontrado.email);
      encontrado.trocarSenha(await this.hasher.gerar(senha.texto), agora);
      await this.usuarios.salvar(encontrado);
      await this.tokens.marcarUsado(token.id, agora);
      return { usuario: encontrado, tokenId: token.id };
    });

    await this.encerrarSessoes.executar({ usuarioId: usuario.id });
    await this.falhas.zerar(this.geradorToken.hash(usuario.email));
    await this.emails.enfileirar({
      modelo: 'SENHA_ALTERADA',
      para: usuario.email,
      idAssunto: tokenId,
      nome: usuario.nome,
    });
  }
}
