import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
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
import { Usuario } from '../../dominio/usuario.entidade';
import {
  IDENTIDADE_EXTERNA_REPOSITORIO,
  type IdentidadeExternaRepositorio,
} from '../portas/identidade-externa.repositorio';
import {
  type IdentidadeOidc,
  PROVEDOR_OIDC,
  type ProvedorOidcPorta,
} from '../portas/provedor-oidc.porta';
import {
  TENTATIVA_OIDC_REPOSITORIO,
  type TentativaOidcRepositorio,
} from '../portas/tentativa-oidc.repositorio';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { ConcluirAutenticacaoCasoDeUso } from './concluir-autenticacao.caso-de-uso';

export type ErroLoginGoogle =
  'GOOGLE_DESATIVADO' | 'GOOGLE_FALHOU' | 'GOOGLE_EMAIL_NAO_VERIFICADO' | 'USUARIO_BLOQUEADO';

export type ResultadoLoginGoogle =
  | { tipo: 'ERRO'; erro: ErroLoginGoogle }
  | { tipo: 'AUTENTICADO'; tokenSessao: string; destino: string }
  | { tipo: 'SEGUNDO_FATOR_EXIGIDO'; tokenDesafio: string };

export interface ConcluirLoginGoogleEntrada {
  idTentativa: string | undefined;
  /** Query recebida no retorno (`code`, `state`, ...). */
  parametrosRetorno: string;
  ip: string;
  agenteUsuario: string;
}

const TAMANHO_MAXIMO_NOME = 120;
export const CAMINHO_COMPLETAR_CADASTRO = '/completar-cadastro';

/**
 * Retorno do Google (RF28 a RF30 da spec 002; RF-AUT-03, RF-AUT-04, DP-21): entra pela conta
 * vinculada ao `sub`; sem vínculo, vincula a conta com o mesmo e-mail verificado ou cria a
 * conta. Nunca lança para o controlador: devolve o erro a mostrar no app.
 */
@Injectable()
export class ConcluirLoginGoogleCasoDeUso {
  constructor(
    @Inject(PROVEDOR_OIDC) private readonly provedor: ProvedorOidcPorta,
    @Inject(TENTATIVA_OIDC_REPOSITORIO) private readonly tentativas: TentativaOidcRepositorio,
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(IDENTIDADE_EXTERNA_REPOSITORIO)
    private readonly identidades: IdentidadeExternaRepositorio,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    private readonly concluirAutenticacao: ConcluirAutenticacaoCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ConcluirLoginGoogleCasoDeUso.name);
  }

  async executar(entrada: ConcluirLoginGoogleEntrada): Promise<ResultadoLoginGoogle> {
    if (!this.provedor.habilitado()) return { tipo: 'ERRO', erro: 'GOOGLE_DESATIVADO' };
    if (entrada.idTentativa === undefined) return { tipo: 'ERRO', erro: 'GOOGLE_FALHOU' };
    const tentativa = await this.tentativas.consumir(entrada.idTentativa);
    if (tentativa === null) return { tipo: 'ERRO', erro: 'GOOGLE_FALHOU' };

    let identidade: IdentidadeOidc;
    try {
      identidade = await this.provedor.concluir(entrada.parametrosRetorno, tentativa);
    } catch (erro) {
      // Detalhe técnico só no log (sem `code` nem tokens); o app recebe só GOOGLE_FALHOU.
      this.logger.warn(
        { motivo: erro instanceof Error ? erro.name : 'desconhecido' },
        'login google recusado',
      );
      return { tipo: 'ERRO', erro: 'GOOGLE_FALHOU' };
    }

    const usuario = await this.resolverUsuario(identidade, entrada.ip);
    if (usuario === null) return { tipo: 'ERRO', erro: 'GOOGLE_EMAIL_NAO_VERIFICADO' };
    if (!usuario.podeEntrar()) return { tipo: 'ERRO', erro: 'USUARIO_BLOQUEADO' };

    usuario.registrarLogin(this.relogio.agora());
    await this.usuarios.salvar(usuario);
    const destino = usuario.estaCompleto() ? tentativa.retorno : CAMINHO_COMPLETAR_CADASTRO;
    const resultado = await this.concluirAutenticacao.executar({
      usuarioId: usuario.id,
      ip: entrada.ip,
      agenteUsuario: entrada.agenteUsuario,
      retorno: destino,
    });
    if (resultado.resultado === 'SEGUNDO_FATOR_EXIGIDO') {
      return { tipo: 'SEGUNDO_FATOR_EXIGIDO', tokenDesafio: resultado.tokenDesafio };
    }
    return { tipo: 'AUTENTICADO', tokenSessao: resultado.tokenSessao, destino };
  }

  /** Regra de conta do RF28/RF29; `null` quando o e-mail não é verificado e não há vínculo. */
  private async resolverUsuario(identidade: IdentidadeOidc, ip: string): Promise<Usuario | null> {
    const vinculo = await this.identidades.buscarPorSujeito('GOOGLE', identidade.sujeito);
    if (vinculo !== null) return this.usuarios.buscarPorId(vinculo.usuarioId);

    const email = identidade.email;
    if (!identidade.emailVerificado || email === null) return null;

    return this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      const existente = await this.usuarios.buscarPorEmail(email);
      const usuario =
        existente ??
        Usuario.criar({
          id: this.geradorId.gerar(),
          nome: this.nomeDe(identidade, email),
          email,
          senhaHash: null,
          documento: null,
          emailJaConfirmado: true,
          agora,
        });
      if (existente === null) await this.usuarios.inserir(usuario);
      await this.identidades.inserir({
        id: this.geradorId.gerar(),
        usuarioId: usuario.id,
        provedor: 'GOOGLE',
        sujeito: identidade.sujeito,
        emailNoVinculo: email,
        criadoEm: agora,
      });
      await this.auditoria.registrar({
        acao: existente === null ? 'usuario.cadastrado_google' : 'usuario.google_vinculado',
        atorTipo: 'USUARIO',
        atorId: usuario.id,
        recursoTipo: 'usuario',
        recursoId: usuario.id,
        ip,
      });
      return usuario;
    });
  }

  private nomeDe(identidade: IdentidadeOidc, email: string): string {
    const nome = identidade.nome?.trim() ?? '';
    const escolhido = nome.length >= 2 ? nome : (email.split('@')[0] ?? email);
    return escolhido.slice(0, TAMANHO_MAXIMO_NOME);
  }
}
