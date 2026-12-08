import type { NivelPedido } from '../../dominio/nivel';
import type { Pedido, StatusPedido } from '../../dominio/pedido.entidade';

export const PEDIDO_REPOSITORIO = Symbol('PEDIDO_REPOSITORIO');

/** Filtros da listagem (RF23); período já convertido para UTC, `[inicio, fim)`. */
export interface FiltroPedidos {
  /** `null` só na listagem da plataforma (010). */
  organizacaoId: string | null;
  status?: readonly StatusPedido[];
  nivel?: NivelPedido;
  usuarioId?: string;
  inicio?: Date;
  fim?: Date;
  pagina: number;
  tamanho: number;
}

export interface PaginaPedidos {
  itens: Pedido[];
  total: number;
}

/** Quantidade de pedidos por status (painel da plataforma, spec 010). */
export type ContagemPorStatus = Partial<Record<StatusPedido, number>>;

export interface PedidoRepositorio {
  inserir(pedido: Pedido): Promise<void>;
  salvar(pedido: Pedido): Promise<void>;
  buscarPorId(id: string): Promise<Pedido | null>;
  /** `SELECT ... FOR UPDATE` na transação corrente. */
  bloquearPorId(id: string): Promise<Pedido | null>;
  /** `CRIADO` ou `AGUARDANDO_CODIGO` da organização (ADR-001). */
  contarEmAndamento(organizacaoId: string): Promise<number>;
  listar(filtro: FiltroPedidos): Promise<PaginaPedidos>;
  /** Pedidos criados em `[inicio, fim)`, contados por status (spec 010, RF29). */
  contarPorStatus(inicio: Date, fim: Date): Promise<ContagemPorStatus>;
  /** `CRIADO` criados antes do instante (varredura, RF31). */
  criadosAntesDe(instante: Date, limite: number): Promise<Pedido[]>;
  /** Todos os `AGUARDANDO_CODIGO` (varredura confere se o código já chegou). */
  aguardandoCodigo(limite: number): Promise<Pedido[]>;
  /** `AGUARDANDO_CODIGO` com prazo da tentativa ou janela vencidos antes do instante. */
  aguardandoComPrazoVencido(instante: Date, limite: number): Promise<Pedido[]>;
  /** `CODIGO_RECEBIDO` com a janela fechada antes do instante. */
  comCodigoEJanelaVencida(instante: Date, limite: number): Promise<Pedido[]>;
  /** RF30: apaga o código recebido antes do limite; devolve quantos. */
  apagarCodigosRecebidosAntesDe(limite: Date, agora: Date): Promise<number>;
}
