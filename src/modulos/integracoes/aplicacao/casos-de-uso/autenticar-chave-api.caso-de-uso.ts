import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import {
  type ChaveApi,
  INTERVALO_REGISTRO_USO_MS,
  lerChaveApi,
  prefixoExibido,
} from '../../dominio/chave-api.entidade';
import type { EscopoChaveApi } from '../../dominio/escopo-chave-api';
import { IntegracoesErros } from '../../dominio/integracoes.erros';
import {
  ACESSO_ORGANIZACAO,
  type AcessoOrganizacaoPorta,
} from '../portas/acesso-organizacao.porta';
import { CHAVE_API_REPOSITORIO, type ChaveApiRepositorio } from '../portas/chave-api.repositorio';
import {
  CONTADOR_FALHAS_AUTENTICACAO,
  type ContadorFalhasAutenticacaoPorta,
} from '../portas/contador-falhas-autenticacao.porta';
import {
  SEGREDOS_INTEGRACOES,
  type SegredosIntegracoesPorta,
} from '../portas/segredos-integracoes.porta';

const PREFIXO_BEARER = /^bearer\s+/i;

/** SHA-256 hex de comparação quando o prefixo não existe. */
const HASH_VAZIO = '0'.repeat(64);

export interface EntradaAutenticarChaveApi {
  /** Valor bruto do cabeçalho `Authorization` (pode faltar). */
  autorizacao: string | undefined;
  /** IP real do cliente (proxy confiável da 001). */
  ip: string;
  /** Escopos exigidos pela rota (`@EscoposChaveApi`); vazio = qualquer chave válida. */
  escopos: readonly EscopoChaveApi[];
}

/** Quem age pela chave (ADR-003): organização dona, criador e a própria chave. */
export interface ChaveAutenticada {
  organizacaoId: string;
  usuarioId: string;
  chaveApiId: string;
}

/**
 * RF05 a RF11 (Design técnico, Autenticação): IP acima do limite de falhas recebe 429 antes do
 * banco; formato, prefixo, hash (tempo constante), revogação e criador sem acesso dão o mesmo
 * 401 (RF06, RF09) e contam como falha do IP; IP fora da lista, organização bloqueada e escopo
 * faltando dão 403. Uso registrado no máximo uma vez por minuto (RF11).
 */
@Injectable()
export class AutenticarChaveApiCasoDeUso {
  constructor(
    @Inject(CHAVE_API_REPOSITORIO) private readonly chaves: ChaveApiRepositorio,
    @Inject(SEGREDOS_INTEGRACOES) private readonly segredos: SegredosIntegracoesPorta,
    @Inject(ACESSO_ORGANIZACAO) private readonly acesso: AcessoOrganizacaoPorta,
    @Inject(CONTADOR_FALHAS_AUTENTICACAO)
    private readonly falhas: ContadorFalhasAutenticacaoPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AutenticarChaveApiCasoDeUso.name);
  }

  async executar(entrada: EntradaAutenticarChaveApi): Promise<ChaveAutenticada> {
    const reiniciaEmSegundos = await this.falhas.bloqueado(entrada.ip);
    if (reiniciaEmSegundos !== null) {
      throw IntegracoesErros.muitasFalhasAutenticacao(reiniciaEmSegundos);
    }
    try {
      return await this.autenticar(entrada);
    } catch (erro) {
      if (erro instanceof ErroDominio && erro.tipo === 'NAO_AUTENTICADO') {
        await this.falhas.registrarFalha(entrada.ip);
      }
      throw erro;
    }
  }

  private async autenticar(entrada: EntradaAutenticarChaveApi): Promise<ChaveAutenticada> {
    const autorizacao = entrada.autorizacao?.trim() ?? '';
    if (!PREFIXO_BEARER.test(autorizacao)) throw IntegracoesErros.chaveAusente();
    const lida = lerChaveApi(autorizacao.replace(PREFIXO_BEARER, ''));
    if (lida === null) throw IntegracoesErros.chaveInvalida();

    const chave = await this.chaves.buscarPorPrefixo(lida.prefixo);
    // Sem chave, o hash é comparado com um hash qualquer: o tempo da resposta não diz se o
    // prefixo existe.
    const confere = this.segredos.segredoConfere(lida.segredo, chave?.hashSegredo ?? HASH_VAZIO);
    if (chave === null || !confere || !chave.estaAtiva()) throw IntegracoesErros.chaveInvalida();

    if (!chave.ipPermitido(entrada.ip)) {
      this.logger.warn(
        { prefixo: prefixoExibido(chave.prefixo), chaveApiId: chave.id },
        'chave de api usada de ip fora da lista',
      );
      throw IntegracoesErros.ipNaoPermitido(prefixoExibido(chave.prefixo));
    }
    if (await this.acesso.organizacaoBloqueada(chave.organizacaoId)) {
      throw IntegracoesErros.organizacaoBloqueada();
    }
    if (!(await this.acesso.ehAdminAtivo(chave.organizacaoId, chave.criadaPorUsuarioId))) {
      throw IntegracoesErros.chaveInvalida();
    }
    const faltantes = chave.escoposFaltantes(entrada.escopos);
    if (faltantes.length > 0) throw IntegracoesErros.escopoInsuficiente(faltantes);

    await this.registrarUso(chave, entrada.ip);
    return {
      organizacaoId: chave.organizacaoId,
      usuarioId: chave.criadaPorUsuarioId,
      chaveApiId: chave.id,
    };
  }

  private async registrarUso(chave: ChaveApi, ip: string): Promise<void> {
    const agora = this.relogio.agora();
    if (!chave.deveRegistrarUso(agora)) return;
    // Grava só se o último uso tiver um minuto ou mais (`ultimo_uso_em < agora - 1 min + 1 ms`).
    const usadoAntesDe = new Date(agora.getTime() - INTERVALO_REGISTRO_USO_MS + 1);
    await this.chaves.registrarUso(chave.id, agora, ip, usadoAntesDe);
  }
}
