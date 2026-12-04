import { Inject, Injectable } from '@nestjs/common';
import { DESAFIO_VALIDADE_SEGUNDOS } from '../opcoes-identidade';
import {
  DESAFIO_SEGUNDO_FATOR_REPOSITORIO,
  type DesafioSegundoFatorRepositorio,
} from '../portas/desafio-segundo-fator.repositorio';
import {
  FATOR_DOIS_FATORES_REPOSITORIO,
  type FatorDoisFatoresRepositorio,
} from '../portas/fator-dois-fatores.repositorio';
import { GERADOR_TOKEN, type GeradorTokenPorta } from '../portas/gerador-token.porta';
import { CriarSessaoCasoDeUso } from './criar-sessao.caso-de-uso';

export interface ConcluirAutenticacaoEntrada {
  usuarioId: string;
  ip: string;
  agenteUsuario: string;
  /** Caminho do app para depois do segundo fator (login com Google). */
  retorno?: string | null;
}

export type ResultadoAutenticacao =
  | { resultado: 'AUTENTICADO'; tokenSessao: string; sessaoId: string }
  | { resultado: 'SEGUNDO_FATOR_EXIGIDO'; tokenDesafio: string };

/**
 * Depois de provar a identidade (senha ou Google): com 2FA ativa cria o desafio de segundo
 * fator (RF13, RF30), sem sessão; sem 2FA cria a sessão (RF12).
 */
@Injectable()
export class ConcluirAutenticacaoCasoDeUso {
  constructor(
    @Inject(FATOR_DOIS_FATORES_REPOSITORIO) private readonly fatores: FatorDoisFatoresRepositorio,
    @Inject(DESAFIO_SEGUNDO_FATOR_REPOSITORIO)
    private readonly desafios: DesafioSegundoFatorRepositorio,
    @Inject(GERADOR_TOKEN) private readonly tokens: GeradorTokenPorta,
    private readonly criarSessao: CriarSessaoCasoDeUso,
  ) {}

  async executar(entrada: ConcluirAutenticacaoEntrada): Promise<ResultadoAutenticacao> {
    const fator = await this.fatores.buscarPorUsuario(entrada.usuarioId);
    if (fator?.ativadoEm != null) {
      const { token, hash } = this.tokens.gerar();
      await this.desafios.criar(
        hash,
        { usuarioId: entrada.usuarioId, retorno: entrada.retorno ?? null, erros: 0 },
        DESAFIO_VALIDADE_SEGUNDOS,
      );
      return { resultado: 'SEGUNDO_FATOR_EXIGIDO', tokenDesafio: token };
    }
    const { token, sessao } = await this.criarSessao.executar({
      usuarioId: entrada.usuarioId,
      segundoFatorVerificado: false,
      ip: entrada.ip,
      agenteUsuario: entrada.agenteUsuario,
    });
    return { resultado: 'AUTENTICADO', tokenSessao: token, sessaoId: sessao.id };
  }
}
