import type { AtivacaoWaba, StatusAtivacaoWaba } from '../../dominio/ativacao-waba.entidade';

export const ATIVACAO_WABA_REPOSITORIO = Symbol('ATIVACAO_WABA_REPOSITORIO');

export interface FiltroAtivacoes {
  organizacaoId: string;
  pedidoId?: string;
  status?: StatusAtivacaoWaba;
  pagina: number;
  tamanho: number;
}

export interface AtivacaoWabaRepositorio {
  criar(ativacao: AtivacaoWaba): Promise<void>;
  salvar(ativacao: AtivacaoWaba): Promise<void>;
  /** `SELECT ... FOR UPDATE` na transação corrente. */
  bloquearPorId(id: string): Promise<AtivacaoWaba | null>;
  buscarDaOrganizacao(organizacaoId: string, id: string): Promise<AtivacaoWaba | null>;
  buscarPorPedido(pedidoId: string): Promise<AtivacaoWaba | null>;
  listar(filtro: FiltroAtivacoes): Promise<{ itens: AtivacaoWaba[]; total: number }>;
  /** Ids `EM_ANDAMENTO` sem mudança desde `antesDe` (varredura). */
  listarParadas(antesDe: Date, limite: number): Promise<string[]>;
  /** Ativações `EM_ANDAMENTO` em WABAs da BM. */
  contarEmAndamentoNaBm(bmId: string): Promise<number>;
  /**
   * Ativações `EM_ANDAMENTO` na BM cujo número ainda não está em `meta_numeros` (teto de
   * números, RF15): a que já foi sincronizada é contada pelos números, não aqui.
   */
  contarEmAndamentoForaDosNumerosNaBm(bmId: string): Promise<number>;
}
