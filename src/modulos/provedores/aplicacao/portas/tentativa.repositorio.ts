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

export interface FiltroTentativas {
  pagina: number;
  tamanho: number;
  provedor?: CodigoProvedor;
  status?: StatusTentativa;
  de?: Date;
  ate?: Date;
  organizacaoId?: string;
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
  /** Soma de custo + custo adicional (reais) das tentativas com número, por pedido (RF29). */
  custosPorPedidos(pedidoIds: readonly string[]): Promise<Map<string, bigint>>;
  /** Tentativas que a varredura confere (status em andamento). */
  listarEmAndamento(status: readonly StatusTentativa[], limite: number): Promise<Tentativa[]>;
  /** Apaga código e texto do SMS recebidos antes de `limite` (RF30). Devolve quantas. */
  apagarCodigosAntigos(limite: Date, agora: Date): Promise<number>;
}
