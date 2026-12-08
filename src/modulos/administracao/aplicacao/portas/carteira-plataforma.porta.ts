import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { Periodo } from '../../dominio/periodo';
import type { AtorPlataforma } from '../ator-plataforma';
import type {
  Pagina,
  TipoLancamentoPlataforma,
  TipoReferenciaPlataforma,
} from '../contratos-plataforma';

export const CARTEIRA_PLATAFORMA = Symbol('CARTEIRA_PLATAFORMA');

export interface SaldoPlataforma {
  disponivel: Dinheiro;
  reservado: Dinheiro;
}

export interface LancamentoPlataforma {
  id: string;
  tipo: TipoLancamentoPlataforma;
  valor: Dinheiro;
  efeitoDisponivel: Dinheiro;
  efeitoReservado: Dinheiro;
  saldoDisponivelApos: Dinheiro;
  saldoReservadoApos: Dinheiro;
  referencia: { tipo: TipoReferenciaPlataforma; id: string };
  descricao: string;
  motivo: string | null;
  autor: { tipo: string; id: string | null };
  criadoEm: Date;
}

export interface FiltroLancamentosPlataforma {
  organizacaoId: string;
  tipos?: readonly TipoLancamentoPlataforma[];
  /** `AAAA-MM-DD`, dia de São Paulo (validado pela 004). */
  de?: string;
  ate?: string;
  pagina: number;
  tamanho: number;
}

export interface ResumoFinanceiroPlataforma {
  receitaPedidos: Dinheiro;
  receitaLandings: Dinheiro;
  estornos: Dinheiro;
  estornosPedidos: Dinheiro;
  ajustesCredito: Dinheiro;
  ajustesDebito: Dinheiro;
}

export interface AjusteRealizado {
  lancamentoId: string;
  saldoDisponivel: Dinheiro;
  saldoReservado: Dinheiro;
}

/** Carteira e livro-caixa pelos casos de uso exportados da 004. */
export interface CarteiraPlataformaPorta {
  saldo(organizacaoId: string): Promise<SaldoPlataforma>;
  /**
   * Lançamento `AJUSTE` com sinal; a 004 audita `carteira.ajuste_manual` na mesma transação e
   * recusa o débito que negativaria o disponível (`CARTEIRA_AJUSTE_SALDO_NEGATIVO`).
   */
  ajustar(entrada: {
    organizacaoId: string;
    valor: Dinheiro;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<AjusteRealizado>;
  lancamentos(filtro: FiltroLancamentosPlataforma): Promise<Pagina<LancamentoPlataforma>>;
  /** Reserva, captura, liberação e estornos de um pedido da organização, em ordem. */
  lancamentosDoPedido(organizacaoId: string, pedidoId: string): Promise<LancamentoPlataforma[]>;
  resumirPeriodo(periodo: Periodo): Promise<ResumoFinanceiroPlataforma>;
}
