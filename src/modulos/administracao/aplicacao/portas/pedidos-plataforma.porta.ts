import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { Periodo } from '../../dominio/periodo';
import type { AtorPlataforma } from '../ator-plataforma';
import type {
  NivelPedidoPlataforma,
  Pagina,
  StatusPedidoPlataforma,
} from '../contratos-plataforma';

export const PEDIDOS_PLATAFORMA = Symbol('PEDIDOS_PLATAFORMA');

/** Pedido como a plataforma vê, sem o código recebido nem o texto do SMS (RNF04). */
export interface PedidoPlataforma {
  id: string;
  organizacaoId: string;
  criadoPor: { usuarioId: string; nome: string };
  origem: string;
  nivel: NivelPedidoPlataforma;
  status: StatusPedidoPlataforma;
  motivoCancelamento: string | null;
  preco: Dinheiro;
  /** Preço quando capturado, senão zero. */
  capturado: Dinheiro;
  /** Soma dos estornos. */
  estornado: Dinheiro;
  estornadoEm: Date | null;
  numeroTelefone: string | null;
  tentativaAtual: number;
  tentativasMaximas: number;
  janelaExpiraEm: Date;
  codigoRecebidoEm: Date | null;
  criadoEm: Date;
  finalizadoEm: Date | null;
  atualizadoEm: Date;
}

export interface PedidoPlataformaDetalhe extends PedidoPlataforma {
  linhaDoTempo: { tipo: string; ocorridoEm: Date; descricao: string }[];
}

export interface FiltroPedidosPlataforma {
  organizacaoId?: string;
  status?: readonly StatusPedidoPlataforma[];
  nivel?: NivelPedidoPlataforma;
  /** `AAAA-MM-DD`, dia de São Paulo (validado pela 006). */
  de?: string;
  ate?: string;
  pagina: number;
  tamanho: number;
}

/** Valores do pedido para o estorno, lidos com a linha bloqueada (transação corrente). */
export interface SituacaoEstornoPlataforma {
  organizacaoId: string;
  capturado: Dinheiro;
  estornado: Dinheiro;
  estornavel: Dinheiro;
}

export interface EstornoRealizado {
  lancamentoId: string;
  estornadoTotal: Dinheiro;
  saldoDisponivel: Dinheiro;
}

export interface PrecoNivelPlataforma {
  nivel: NivelPedidoPlataforma;
  /** `null` = nível sem preço, indisponível para compra. */
  preco: Dinheiro | null;
  atualizadoEm: Date | null;
  atualizadoPorUsuarioId: string | null;
}

export interface ContagemPedidosPeriodo {
  total: number;
  porStatus: Record<StatusPedidoPlataforma, number>;
}

/** Pedidos e preços por nível pelos casos de uso exportados da 006. */
export interface PedidosPlataformaPorta {
  listar(filtro: FiltroPedidosPlataforma): Promise<Pagina<PedidoPlataforma>>;
  /** `null` quando o pedido não existe. */
  obter(pedidoId: string): Promise<PedidoPlataformaDetalhe | null>;
  /** `null` quando o pedido não existe. Bloqueia a linha na transação corrente. */
  situacaoEstorno(pedidoId: string): Promise<SituacaoEstornoPlataforma | null>;
  estornar(entrada: {
    pedidoId: string;
    organizacaoId: string;
    valor: Dinheiro;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<EstornoRealizado>;
  resumirPeriodo(periodo: Periodo): Promise<ContagemPedidosPeriodo>;
  contarEmAndamento(organizacaoId: string): Promise<number>;
  precosNiveis(): Promise<PrecoNivelPlataforma[]>;
  /** `preco: null` remove o preço do nível. */
  definirPrecoNivel(
    nivel: NivelPedidoPlataforma,
    preco: Dinheiro | null,
    ator: AtorPlataforma,
  ): Promise<PrecoNivelPlataforma>;
}
