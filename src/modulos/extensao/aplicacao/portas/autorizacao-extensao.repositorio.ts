import type { AutorizacaoExtensao } from '../../dominio/autorizacao-extensao';

export const AUTORIZACAO_EXTENSAO_REPOSITORIO = Symbol('AUTORIZACAO_EXTENSAO_REPOSITORIO');

export interface AutorizacaoExtensaoRepositorio {
  salvar(
    hashCodigo: string,
    autorizacao: AutorizacaoExtensao,
    segundosDeVida: number,
  ): Promise<void>;
  /** Lê e apaga numa operação só: cada código serve uma vez, mesmo com trocas simultâneas. */
  consumir(hashCodigo: string): Promise<AutorizacaoExtensao | null>;
}
