import { Inject, Injectable } from '@nestjs/common';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { DESAFIO_ERROS_MAXIMOS } from '../opcoes-identidade';
import {
  DESAFIO_SEGUNDO_FATOR_REPOSITORIO,
  type DesafioSegundoFatorRepositorio,
} from '../portas/desafio-segundo-fator.repositorio';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { USUARIO_REPOSITORIO, type UsuarioRepositorio } from '../portas/usuario.repositorio';
import {
  type CodigoInformado,
  ConferirCodigoDoisFatoresCasoDeUso,
} from './conferir-codigo-dois-fatores.caso-de-uso';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';

export interface VerificarSegundoFatorLoginEntrada extends CodigoInformado {
  tokenDesafio: string | undefined;
  ip: string;
  agenteUsuario: string;
}

export interface SegundoFatorVerificado {
  tokenSessao: string;
  /** Caminho do app guardado no desafio (login com Google), se houver. */
  retorno: string | null;
}

/** Segundo fator do login (RF14, RF15 da spec 002). */
@Injectable()
export class VerificarSegundoFatorLoginCasoDeUso {
  constructor(
    @Inject(DESAFIO_SEGUNDO_FATOR_REPOSITORIO)
    private readonly desafios: DesafioSegundoFatorRepositorio,
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(GERADOR_TOKEN) private readonly geradorToken: GeradorTokenPorta,
    private readonly conferirCodigo: ConferirCodigoDoisFatoresCasoDeUso,
    private readonly criarSessao: CriarSessaoCasoDeUso,
  ) {}

  async executar(entrada: VerificarSegundoFatorLoginEntrada): Promise<SegundoFatorVerificado> {
    if (entrada.tokenDesafio === undefined) throw IdentidadeErros.desafioInvalido();
    const hash = this.geradorToken.hash(entrada.tokenDesafio);
    const desafio = await this.desafios.buscar(hash);
    if (desafio === null || desafio.erros >= DESAFIO_ERROS_MAXIMOS) {
      throw IdentidadeErros.desafioInvalido();
    }
    const usuario = await this.usuarios.buscarPorId(desafio.usuarioId);
    if (usuario === null) throw IdentidadeErros.desafioInvalido();

    const conferiu = await this.conferirCodigo.executar(usuario.id, entrada);
    if (!conferiu) {
      const erros = await this.desafios.registrarErro(hash);
      if (erros >= DESAFIO_ERROS_MAXIMOS) await this.desafios.remover(hash, usuario.id);
      throw IdentidadeErros.codigoDoisFatoresInvalido();
    }

    await this.desafios.remover(hash, usuario.id);
    if (!usuario.podeEntrar()) throw IdentidadeErros.usuarioBloqueado();
    const { token } = await this.criarSessao.executar({
      usuarioId: usuario.id,
      segundoFatorVerificado: true,
      ip: entrada.ip,
      agenteUsuario: entrada.agenteUsuario,
    });
    return { tokenSessao: token, retorno: desafio.retorno };
  }
}
