import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import type { Usuario } from '../../dominio/usuario.entidade';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import {
  ORGANIZACAO_INICIAL,
  type OrganizacaoInicialPorta,
} from '../portas/organizacao-inicial.porta';
import {
  TOKEN_VERIFICACAO_REPOSITORIO,
  type TokenVerificacao,
  type TokenVerificacaoRepositorio,
} from '../portas/token-verificacao.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';

export interface EmailConfirmado {
  emailConfirmado: true;
  cadastroCompleto: boolean;
}

/** Token existe, não foi usado e não venceu (RF09: as três falhas respondem igual). */
export function tokenEstaValido(
  token: TokenVerificacao | null,
  agora: Date,
): token is TokenVerificacao {
  return token !== null && token.usadoEm === null && agora.getTime() <= token.expiraEm.getTime();
}

/** Cria a organização inicial do usuário (RF-ORG-01) na transação corrente. */
export async function criarOrganizacaoInicial(
  porta: OrganizacaoInicialPorta,
  usuario: Usuario,
): Promise<void> {
  const documento = usuario.documento;
  if (documento === null) return;
  await porta.criar({
    usuarioId: usuario.id,
    nome: usuario.nome,
    documentoTipo: documento.tipo,
    documentoNumero: documento.numero,
    email: usuario.email,
  });
}

/** Confirmação de e-mail por link de uso único (RF07 a RF09 da spec 002). */
@Injectable()
export class ConfirmarEmailCasoDeUso {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(TOKEN_VERIFICACAO_REPOSITORIO) private readonly tokens: TokenVerificacaoRepositorio,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(ORGANIZACAO_INICIAL) private readonly organizacaoInicial: OrganizacaoInicialPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  executar(entrada: { token: string }): Promise<EmailConfirmado> {
    const hash = this.geradorToken.hash(entrada.token);
    return this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const token = await this.tokens.buscarPorHashComBloqueio(hash, 'CONFIRMACAO_EMAIL');
      if (!tokenEstaValido(token, agora)) throw IdentidadeErros.tokenInvalido();

      const usuario = await this.usuarios.buscarPorIdComBloqueio(token.usuarioId);
      if (usuario === null) throw IdentidadeErros.tokenInvalido();

      const ficouCompleto = usuario.confirmarEmail(agora);
      await this.usuarios.salvar(usuario);
      await this.tokens.marcarUsado(token.id, agora);
      if (ficouCompleto) await criarOrganizacaoInicial(this.organizacaoInicial, usuario);
      return { emailConfirmado: true, cadastroCompleto: usuario.estaCompleto() };
    });
  }
}
