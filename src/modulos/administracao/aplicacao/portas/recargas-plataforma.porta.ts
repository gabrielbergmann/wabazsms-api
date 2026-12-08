import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { Periodo, PeriodoAberto } from '../../dominio/periodo';
import type { Pagina, StatusRecargaPlataforma } from '../contratos-plataforma';

export const RECARGAS_PLATAFORMA = Symbol('RECARGAS_PLATAFORMA');

/** Recarga como a plataforma vê, sem os dados do Pix (copia e cola, QR, link). */
export interface RecargaPlataforma {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  valor: Dinheiro;
  status: StatusRecargaPlataforma;
  adaptador: string;
  expiraEm: Date | null;
  confirmadaEm: Date | null;
  valorPago: Dinheiro | null;
  criadoEm: Date;
}

export interface FiltroRecargasPlataforma extends PeriodoAberto {
  organizacaoId?: string;
  status?: StatusRecargaPlataforma;
  pagina: number;
  tamanho: number;
}

/** Recargas pelos casos de uso exportados da 004. */
export interface RecargasPlataformaPorta {
  listar(filtro: FiltroRecargasPlataforma): Promise<Pagina<RecargaPlataforma>>;
  /** Confirmadas no período. */
  resumirPeriodo(periodo: Periodo): Promise<{ quantidade: number; valor: Dinheiro }>;
}
