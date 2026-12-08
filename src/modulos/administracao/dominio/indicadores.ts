import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';

const BPS = 10_000n;

/** Divisão inteira arredondada para baixo (também para negativos). */
function dividirParaBaixo(dividendo: bigint, divisor: bigint): bigint {
  const quociente = dividendo / divisor;
  const temResto = dividendo % divisor !== 0n;
  return temResto && dividendo < 0n !== divisor < 0n ? quociente - 1n : quociente;
}

/**
 * Pontos-base de `parte` sobre `total` (×10 000), arredondados para baixo; 0 quando o total é
 * zero (RF29).
 */
export function pontosBase(parte: bigint, total: bigint): number {
  if (total === 0n) return 0;
  return Number(dividirParaBaixo(parte * BPS, total));
}

export interface Margem {
  margem: Dinheiro;
  margemBps: number;
}

/**
 * Margem do período (RF29): receita de pedidos − estornos de pedidos − custo dos provedores, em
 * centavos e em pontos-base sobre a receita de pedidos (0 sem receita).
 */
export function margemDoPeriodo(entrada: {
  receitaPedidos: Dinheiro;
  estornosPedidos: Dinheiro;
  custoProvedores: Dinheiro;
}): Margem {
  const margem = entrada.receitaPedidos
    .subtrair(entrada.estornosPedidos)
    .subtrair(entrada.custoProvedores);
  return {
    margem,
    margemBps: pontosBase(margem.centavos, entrada.receitaPedidos.centavos),
  };
}

/** Margem de um pedido (RF21): capturado − estornos do pedido − custo cobrado das tentativas. */
export function margemDoPedido(entrada: {
  capturado: Dinheiro;
  estornado: Dinheiro;
  custo: Dinheiro;
}): Dinheiro {
  return entrada.capturado.subtrair(entrada.estornado).subtrair(entrada.custo);
}

/** Receita líquida (RF29): pedidos + landings − estornos. */
export function receitaLiquida(entrada: {
  receitaPedidos: Dinheiro;
  receitaLandings: Dinheiro;
  estornos: Dinheiro;
}): Dinheiro {
  return entrada.receitaPedidos.somar(entrada.receitaLandings).subtrair(entrada.estornos);
}

/** Soma de valores em reais (lista vazia = zero). */
export function somar(valores: readonly Dinheiro[]): Dinheiro {
  return valores.reduce((total, valor) => total.somar(valor), Dinheiro.zero());
}
