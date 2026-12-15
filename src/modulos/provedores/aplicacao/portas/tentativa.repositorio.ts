import type { CodigoProvedor } from '../../dominio/codigo-provedor';
import type { StatusTentativa, Tentativa } from '../../dominio/tentativa.entidade';

export const TENTATIVA_REPOSITORIO = Symbol('TENTATIVA_REPOSITORIO');

/** Contagens de 7 dias de um provedor (RF08, RF27). */
export interface EstatisticaProvedor {
  /** Tentativas com número criadas no período. */
  tentativas: number;
  /** Com número e código. */
  comCodigo: number;
  /** Com número, terminadas sem código por expiração, troca ou provedor (ADR-006). */
  semCodigo: number;
  /** Custo em reais das tentativas com número sem código (prejuízo provável). */
  custoSemCodigoBrlCentavos: bigint;
}

/**
 * Totais de um provedor num período (painel da plataforma, spec 010, RF29), nas tentativas criadas
 * nele: as que contam na taxa de entrega (`comCodigo` + `semCodigo` de `EstatisticaProvedor`), as
 * que receberam código, a soma dos segundos do número ao código e o custo em reais (custo + custo
 * adicional) das que receberam código, como no RF29 da 005.
 */
export interface ResumoProvedorPeriodo {
  tentativas: number;
  sucessos: number;
  segundosAteCodigo: number;
  custoBrlCentavos: bigint;
}

/** Tentativas de um pedido para a listagem da plataforma (spec 010, RF21). */
export interface ResumoTentativasPedido {
  tentativas: number;
  /** Só das tentativas que receberam código. */
  custoBrlCentavos: bigint;
  /** Provedor da tentativa de maior ordem (a última). */
  provedorFinalId: string;
}

export interface FiltroTentativas {
  pagina: number;
  tamanho: number;
  provedor?: CodigoProvedor;
  status?: StatusTentativa;
  de?: Date;
  ate?: Date;
  organizacaoId?: string;
  /** Tentativas de um pedido (detalhe do pedido na plataforma, spec 010, RF21). */
  pedidoId?: string;
}

/** Linha de tentativa com o código do provedor, para o painel da plataforma (spec 010). */
export interface TentativaComProvedor {
  tentativa: Tentativa;
  provedor: CodigoProvedor;
}

export interface TentativaRepositorio {
  inserir(tentativa: Tentativa): Promise<void>;
  salvar(tentativa: Tentativa): Promise<void>;
  buscarPorId(id: string): Promise<Tentativa | null>;
  bloquearPorId(id: string): Promise<Tentativa | null>;
  buscarPorReferencia(provedorId: string, referenciaExterna: string): Promise<Tentativa | null>;
  listarDoPedido(pedidoId: string): Promise<Tentativa[]>;
  /** Ids dos provedores que já entregaram número neste pedido. */
  provedoresUsadosComNumero(pedidoId: string): Promise<string[]>;
  estatisticasDesde(desde: Date): Promise<Map<string, EstatisticaProvedor>>;
  listar(filtro: FiltroTentativas): Promise<{ itens: TentativaComProvedor[]; total: number }>;
  /** Soma de custo + custo adicional (reais) das tentativas com código, por pedido (RF29). */
  custosPorPedidos(pedidoIds: readonly string[]): Promise<Map<string, bigint>>;
  /** Por id do provedor; período `[inicio, fim)` pela criação da tentativa. */
  resumirPorProvedor(inicio: Date, fim: Date): Promise<Map<string, ResumoProvedorPeriodo>>;
  /** Por pedido, com a última tentativa; pedido sem tentativa fica fora do mapa. */
  resumirPorPedidos(pedidoIds: readonly string[]): Promise<Map<string, ResumoTentativasPedido>>;
  /** Tentativas que a varredura confere (status em andamento). */
  listarEmAndamento(status: readonly StatusTentativa[], limite: number): Promise<Tentativa[]>;
  /** Apaga código e texto do SMS recebidos antes de `limite` (RF30). Devolve quantas. */
  apagarCodigosAntigos(limite: Date, agora: Date): Promise<number>;
}
