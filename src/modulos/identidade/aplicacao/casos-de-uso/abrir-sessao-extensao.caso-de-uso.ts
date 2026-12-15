import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from '../opcoes-identidade';
import { SESSAO_REPOSITORIO, type SessaoRepositorio } from '../portas/sessao.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';

export interface AbrirSessaoExtensaoEntrada {
  usuarioId: string;
  /** Sessão do app em que o usuário autorizou a extensão. */
  sessaoAutorizadoraId: string;
  organizacaoId: string;
  extensaoId: string;
  ip: string;
  agenteUsuario: string;
}

export interface SessaoExtensaoAberta {
  /** Só existe na resposta HTTP da troca; no Redis fica o hash. */
  token: string;
  sessaoId: string;
  expiraEm: Date;
  nomeUsuario: string;
}

/**
 * Abre a sessão só de leitura da extensão de navegador (RF03 e RF05 da spec 012). Devolve
 * `null` se o usuário não pode entrar ou se a sessão que autorizou já terminou: redefinir a
 * senha, ativar a 2FA ou ser bloqueado logo depois de autorizar também anula a autorização.
 */
@Injectable()
export class AbrirSessaoExtensaoCasoDeUso {
  constructor(
    @Inject(SESSAO_REPOSITORIO) private readonly sessoes: SessaoRepositorio,
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
    private readonly criarSessao: CriarSessaoCasoDeUso,
  ) {}

  async executar(entrada: AbrirSessaoExtensaoEntrada): Promise<SessaoExtensaoAberta | null> {
    const usuario = await this.usuarios.buscarPorId(entrada.usuarioId);
    if (usuario?.podeEntrar() !== true) return null;

    const agora = this.relogio.agora();
    const autorizadora = (await this.sessoes.listarDoUsuario(usuario.id)).find(
      (sessao) =>
        sessao.id === entrada.sessaoAutorizadoraId &&
        sessao.tipo === 'APP' &&
        sessao.estaVigente(agora, this.opcoes.sessao),
    );
    if (autorizadora === undefined) return null;

    const { token, sessao } = await this.criarSessao.executar({
      usuarioId: usuario.id,
      segundoFatorVerificado: autorizadora.segundoFatorVerificado,
      organizacaoAtivaId: entrada.organizacaoId,
      extensaoId: entrada.extensaoId,
      ip: entrada.ip,
      agenteUsuario: entrada.agenteUsuario,
    });
    return { token, sessaoId: sessao.id, expiraEm: sessao.expiraEm, nomeUsuario: usuario.nome };
  }
}
