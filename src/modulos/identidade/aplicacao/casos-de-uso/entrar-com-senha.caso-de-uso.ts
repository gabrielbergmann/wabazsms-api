import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade } from '../opcoes-identidade';
import {
  CONTADOR_FALHAS_LOGIN,
  type ContadorFalhasLoginPorta,
} from '../portas/contador-falhas-login.porta';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { HASHER_SENHA, type HasherSenhaPorta } from '../portas/hasher-senha.porta';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import { VERIFICADOR_ROBO, type VerificadorRoboPorta } from '../portas/verificador-robo.porta';
import {
  ConcluirAutenticacaoCasoDeUso,
  type ResultadoAutenticacao,
} from './concluir-autenticacao.caso-de-uso';

export interface EntrarComSenhaEntrada {
  email: string;
  senha: string;
  tokenTurnstile: string;
  ip: string;
  agenteUsuario: string;
}

/** Login por e-mail e senha (RF12, RF13, RF16 a RF18 da spec 002). */
@Injectable()
export class EntrarComSenhaCasoDeUso {
  /** Hash de referência para igualar o tempo quando a conta não existe (RF16). */
  private hashReferencia: Promise<string> | undefined;

  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(VERIFICADOR_ROBO) private readonly robo: VerificadorRoboPorta,
    @Inject(HASHER_SENHA) private readonly hasher: HasherSenhaPorta,
    @Inject(CONTADOR_FALHAS_LOGIN) private readonly falhas: ContadorFalhasLoginPorta,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
    private readonly concluirAutenticacao: ConcluirAutenticacaoCasoDeUso,
  ) {}

  async executar(entrada: EntrarComSenhaEntrada): Promise<ResultadoAutenticacao> {
    const roboConfirmado = await this.robo.verificar({
      token: entrada.tokenTurnstile,
      ip: entrada.ip,
      acaoEsperada: 'login',
    });
    if (!roboConfirmado) throw IdentidadeErros.roboNaoConfirmado();

    const email = entrada.email.trim().toLowerCase();
    const chaveConta = this.geradorToken.hash(email);
    const regra = this.opcoes.falhasLogin;
    if (await this.falhas.estaBloqueado(chaveConta, regra)) {
      throw IdentidadeErros.loginBloqueadoTemporariamente(Math.ceil(regra.bloqueioSegundos / 60));
    }

    const usuario = await this.usuarios.buscarPorEmail(email);
    const senhaHash = usuario?.senhaHash ?? null;
    if (usuario === null || senhaHash === null) {
      await this.hasher.verificar(await this.obterHashReferencia(), entrada.senha);
      await this.falhas.registrarFalha(chaveConta, regra);
      throw IdentidadeErros.credenciaisInvalidas();
    }
    if (!(await this.hasher.verificar(senhaHash, entrada.senha))) {
      await this.falhas.registrarFalha(chaveConta, regra);
      throw IdentidadeErros.credenciaisInvalidas();
    }
    await this.falhas.zerar(chaveConta);
    if (!usuario.podeEntrar()) throw IdentidadeErros.usuarioBloqueado();

    const agora = this.relogio.agora();
    if (this.hasher.precisaRehash(senhaHash)) {
      usuario.trocarSenha(await this.hasher.gerar(entrada.senha), agora);
    }
    usuario.registrarLogin(agora);
    await this.usuarios.salvar(usuario);

    return this.concluirAutenticacao.executar({
      usuarioId: usuario.id,
      ip: entrada.ip,
      agenteUsuario: entrada.agenteUsuario,
    });
  }

  private obterHashReferencia(): Promise<string> {
    this.hashReferencia ??= this.hasher.gerar(this.geradorToken.gerar().token);
    return this.hashReferencia;
  }
}
