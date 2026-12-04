import type { Lancamento, TipoLancamento } from '../../dominio/lancamento.entidade';
import type { ReferenciaLancamento } from '../../dominio/referencia-lancamento';

export const LANCAMENTO_REPOSITORIO = Symbol('LANCAMENTO_REPOSITORIO');

export interface FiltroLancamentos {
  organizacaoId: string;
  /** Vazio = todos os tipos. */
  tipos: readonly TipoLancamento[];
  /** Intervalo `[inicio, fim)` em UTC; `null` = sem limite. */
  inicio: Date | null;
  fim: Date | null;
}

export interface PaginaLancamentos {
  itens: Lancamento[];
  total: number;
}

/** Livro-caixa: só insere e lê (lançamentos são imutáveis, RF02). */
export interface LancamentoRepositorio {
  inserir(lancamentos: readonly Lancamento[]): Promise<void>;
  /** Lançamentos de uma referência, de qualquer carteira (RF04). */
  daReferencia(referencia: ReferenciaLancamento): Promise<Lancamento[]>;
  /** Do mais novo para o mais antigo (RF14). */
  listar(filtro: FiltroLancamentos, pagina: number, tamanho: number): Promise<PaginaLancamentos>;
  contar(filtro: FiltroLancamentos): Promise<number>;
  /** Mesma ordem do `listar`, em lotes, sem carregar tudo em memória (RNF06). */
  percorrerEmLotes(filtro: FiltroLancamentos, tamanhoLote: number): AsyncIterable<Lancamento[]>;
}
