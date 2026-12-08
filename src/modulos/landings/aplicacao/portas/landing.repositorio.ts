import type { Landing, StatusLanding } from '../../dominio/landing.entidade';

export const LANDING_REPOSITORIO = Symbol('LANDING_REPOSITORIO');

/** Filtro da listagem: o status é o efetivo (`PUBLICADA` já vencida conta como `VENCIDA`). */
export interface FiltroLandings {
  /** Sem organização: todas (listagem da plataforma, spec 010, RF23). */
  organizacaoId?: string;
  status?: StatusLanding;
  /** Parte do slug (spec 010, RF23). */
  slug?: string;
  agora: Date;
  pagina: number;
  tamanho: number;
}

export interface PaginaLandings {
  itens: Landing[];
  total: number;
}

export interface LandingRepositorio {
  /** Slug já usado por outra landing não apagada: `LANDING_SLUG_INDISPONIVEL`. */
  inserir(landing: Landing): Promise<void>;
  /** Idem `inserir` para a troca de slug. */
  salvar(landing: Landing): Promise<void>;
  buscarPorId(id: string): Promise<Landing | null>;
  /** `SELECT ... FOR UPDATE` na transação corrente. */
  bloquearPorId(id: string): Promise<Landing | null>;
  buscarPorSlug(slug: string): Promise<Landing | null>;
  slugEmUso(slug: string): Promise<boolean>;
  /** Landings não apagadas da organização (limite `LANDING_MAXIMO_POR_ORGANIZACAO`). */
  contarNaoApagadas(organizacaoId: string): Promise<number>;
  /** Sem filtro de status, não lista as `APAGADA`. Mais recentes primeiro. */
  listar(filtro: FiltroLandings): Promise<PaginaLandings>;
  /** `PUBLICADA` com `venceEm <= agora` (varredura, RF21). */
  publicadasVencidas(agora: Date, limite: number): Promise<Landing[]>;
  /** `PUBLICADA` no ar com `venceEm <= ate` e aviso ainda não dado para esse vencimento (RF20). */
  publicadasParaAvisar(agora: Date, ate: Date, limite: number): Promise<Landing[]>;
  /** `VENCIDA` com `vencidaEm` ou `RETIRADA` com `retiradaEm` antes do limite (RF22). */
  comRetencaoVencida(limite: Date, quantidade: number): Promise<Landing[]>;
}
