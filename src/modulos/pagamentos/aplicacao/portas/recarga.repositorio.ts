import type { AdaptadorPix, Recarga, StatusRecarga } from '../../dominio/recarga.entidade';

export const RECARGA_REPOSITORIO = Symbol('RECARGA_REPOSITORIO');

export interface FiltroRecargas {
  /** `null` = todas as organizações (rota do Super Admin, spec 010). */
  organizacaoId: string | null;
  status?: StatusRecarga;
  /** Criadas em `[inicio, fim)` (UTC; spec 010, RF22). */
  inicio?: Date;
  fim?: Date;
  pagina: number;
  tamanho: number;
}

/** Recargas confirmadas num período (painel da plataforma, spec 010, RF29). */
export interface ResumoRecargas {
  quantidade: number;
  valorCentavos: bigint;
}

export interface RecargaRepositorio {
  inserir(recarga: Recarga): Promise<void>;
  salvar(recarga: Recarga): Promise<void>;
  buscarPorId(id: string): Promise<Recarga | null>;
  /** `SELECT ... FOR UPDATE`; só dentro de transação. */
  bloquearPorId(id: string): Promise<Recarga | null>;
  buscarPorReferencia(adaptador: AdaptadorPix, referenciaGateway: string): Promise<Recarga | null>;
  /** Mais nova primeiro. */
  listar(filtro: FiltroRecargas): Promise<{ itens: Recarga[]; total: number }>;
  /** `CONFIRMADA` com `confirmada_em` em `[inicio, fim)`: quantidade e soma do valor. */
  resumirConfirmadas(inicio: Date, fim: Date): Promise<ResumoRecargas>;
  /** `PENDENTE` mais antigas primeiro (índice parcial da migração). */
  pendentesMaisAntigas(limite: number): Promise<Recarga[]>;
}
