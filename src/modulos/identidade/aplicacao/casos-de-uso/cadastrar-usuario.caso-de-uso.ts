import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Documento } from '../../../../compartilhado/dominio/documento.valor';
import { Email } from '../../dominio/email.valor';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { Senha } from '../../dominio/senha.valor';
import { Usuario } from '../../dominio/usuario.entidade';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade, urlDoApp } from '../opcoes-identidade';
import {
  EMAIL_TRANSACIONAL,
  type EmailTransacionalPorta,
} from '../portas/email-transacional.porta';
import { CONVITES, type ConvitesPorta } from '../portas/convites.porta';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { HASHER_SENHA, type HasherSenhaPorta } from '../portas/hasher-senha.porta';
import {
  ORGANIZACAO_INICIAL,
  type OrganizacaoInicialPorta,
} from '../portas/organizacao-inicial.porta';
import {
  TOKEN_VERIFICACAO_REPOSITORIO,
  type TokenVerificacaoRepositorio,
} from '../portas/token-verificacao.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { VERIFICADOR_ROBO, type VerificadorRoboPorta } from '../portas/verificador-robo.porta';
import { criarOrganizacaoInicial } from './confirmar-email.caso-de-uso';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';

export interface CadastrarUsuarioEntrada {
  nome: string;
  email: string;
  senha: string;
  documento: string;
  tokenTurnstile: string;
  ip: string;
  agenteUsuario: string;
  /**
   * Cadastro pelo link de convite (RF23 da spec 003, ADR-003): o token prova a posse da caixa
   * de e-mail, então a conta já nasce confirmada, entra na organização do convite e a sessão
   * abre com ela ativa.
   */
  tokenConvite?: string;
}

export interface UsuarioCadastrado {
  usuarioId: string;
  tokenSessao: string;
}

/** Cadastro por e-mail e senha (RF01 a RF06 da spec 002; RF-AUT-01, 02, 05 e 07). */
@Injectable()
export class CadastrarUsuarioCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(TOKEN_VERIFICACAO_REPOSITORIO) private readonly tokens: TokenVerificacaoRepositorio,
    @Inject(VERIFICADOR_ROBO) private readonly robo: VerificadorRoboPorta,
    @Inject(HASHER_SENHA) private readonly hasher: HasherSenhaPorta,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(ORGANIZACAO_INICIAL) private readonly organizacaoInicial: OrganizacaoInicialPorta,
    @Inject(EMAIL_TRANSACIONAL) private readonly emails: EmailTransacionalPorta,
    @Inject(CONVITES) private readonly convites: ConvitesPorta,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
    private readonly criarSessao: CriarSessaoCasoDeUso,
  ) {}

  async executar(entrada: CadastrarUsuarioEntrada): Promise<UsuarioCadastrado> {
    const roboConfirmado = await this.robo.verificar({
      token: entrada.tokenTurnstile,
      ip: entrada.ip,
      acaoEsperada: 'cadastro',
    });
    if (!roboConfirmado) throw IdentidadeErros.roboNaoConfirmado();

    const email = Email.criar(entrada.email);
    const documento = Documento.criar(entrada.documento);
    const senha = Senha.criar(entrada.senha, email.valor);
    const tokenConvite = entrada.tokenConvite;
    // Convite inválido ou de outro e-mail: recusa antes de criar qualquer coisa (fluxo 6).
    if (tokenConvite !== undefined) {
      await this.convites.validarParaCadastro(tokenConvite, email.valor);
    }
    const senhaHash = await this.hasher.gerar(senha.texto);
    const confirmado = tokenConvite !== undefined;

    const { usuario, confirmacao, organizacaoAtivaId } = await this.transacao.emTransacao(
      async () => {
        if ((await this.usuarios.buscarPorEmail(email.valor)) !== null) {
          throw IdentidadeErros.emailJaCadastrado();
        }
        const agora = this.relogio.agora();
        const novo = Usuario.criar({
          id: this.geradorId.gerar(),
          nome: entrada.nome,
          email: email.valor,
          senhaHash,
          documento,
          emailJaConfirmado: confirmado,
          agora,
        });
        await this.usuarios.inserir(novo);

        if (tokenConvite !== undefined) {
          await criarOrganizacaoInicial(this.organizacaoInicial, novo);
          const { organizacaoId } = await this.convites.aceitarNoCadastro({
            token: tokenConvite,
            usuarioId: novo.id,
            email: novo.email,
            ip: entrada.ip,
          });
          return { usuario: novo, confirmacao: null, organizacaoAtivaId: organizacaoId };
        }

        const { token, hash } = this.geradorToken.gerar();
        const id = this.geradorId.gerar();
        await this.tokens.inserir({
          id,
          usuarioId: novo.id,
          tipo: 'CONFIRMACAO_EMAIL',
          hash,
          expiraEm: new Date(agora.getTime() + this.opcoes.confirmacaoEmailValidadeSegundos * 1000),
          usadoEm: null,
          criadoEm: agora,
        });
        return { usuario: novo, confirmacao: { id, token }, organizacaoAtivaId: null };
      },
    );

    if (confirmacao !== null) {
      await this.emails.enfileirar({
        modelo: 'CONFIRMACAO_EMAIL',
        para: usuario.email,
        idAssunto: confirmacao.id,
        nome: usuario.nome,
        link: urlDoApp(
          this.opcoes.appUrl,
          `/confirmar-email?token=${encodeURIComponent(confirmacao.token)}`,
        ),
      });
    }

    const { token } = await this.criarSessao.executar({
      usuarioId: usuario.id,
      segundoFatorVerificado: false,
      organizacaoAtivaId,
      ip: entrada.ip,
      agenteUsuario: entrada.agenteUsuario,
    });
    return { usuarioId: usuario.id, tokenSessao: token };
  }
}
