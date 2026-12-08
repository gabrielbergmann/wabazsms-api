import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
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

/**
 * Soma dos lançamentos de um período agrupada por tipo, tipo de referência e sentido do efeito
 * no disponível (painel da plataforma, spec 010, RF29 e RF30).
 */
export interface SomaLancamentos {
  tipo: TipoLancamento;
  referenciaTipo: string;
  /** O lançamento aumenta o disponível (ex.: ajuste a crédito). */
  credito: boolean;
  total: Dinheiro;
}

/** Livro-caixa: só insere e lê (lançamentos são imutáveis, RF02). */
export interface LancamentoRepositorio {
  inserir(lancamentos: readonly Lancamento[]): Promise<void>;
  /** Lançamentos de uma referência, de qualquer carteira (RF04). */
  daReferencia(referencia: ReferenciaLancamento): Promise<Lancamento[]>;
  /** Do mais novo para o mais antigo (RF14). */
  listar(filtro: FiltroLancamentos, pagina: number, tamanho: number): Promise<PaginaLancamentos>;
  contar(filtro: FiltroLancamentos): Promise<number>;
  /** `CAPTURA`, `ESTORNO` e `AJUSTE` criados em `[inicio, fim)`, de todas as carteiras. */
  somarPeriodo(inicio: Date, fim: Date): Promise<SomaLancamentos[]>;
  /** Mesma ordem do `listar`, em lotes, sem carregar tudo em memória (RNF06). */
  percorrerEmLotes(filtro: FiltroLancamentos, tamanhoLote: number): AsyncIterable<Lancamento[]>;
}
