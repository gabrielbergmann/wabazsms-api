import type { CotacaoDolar } from '../../dominio/cotacao-dolar';

export const COTACAO_REPOSITORIO = Symbol('COTACAO_REPOSITORIO');

export interface NovaCotacao {
  id: string;
  cotacao: CotacaoDolar;
  registradaPorUsuarioId: string | null;
  criadoEm: Date;
}

export interface CotacaoRepositorio {
  /** A mais recente pela data informada e, no empate, pelo registro. */
  vigente(): Promise<CotacaoDolar | null>;
  inserir(nova: NovaCotacao): Promise<void>;
}
