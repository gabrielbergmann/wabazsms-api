import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import type { NivelPedido } from './nivel';
import { PedidosErros } from './pedidos.erros';

/** Faixa aceita para o preço de um nível (RF28): R$ 1,00 a R$ 1.000,00. */
export const PRECO_MINIMO_CENTAVOS = 100n;
export const PRECO_MAXIMO_CENTAVOS = 100_000n;

export interface PrecoNivel {
  nivel: NivelPedido;
  /** `null` = nível sem preço, indisponível para compra (DP-01). */
  preco: Dinheiro | null;
  atualizadoPorUsuarioId: string | null;
  atualizadoEm: Date;
}

/** Valida o preço do Super Admin (RF28); `null` remove o preço. */
export function precoValidado(centavos: number | null): Dinheiro | null {
  if (centavos === null) return null;
  if (!Number.isSafeInteger(centavos)) throw PedidosErros.precoInvalido();
  const valor = BigInt(centavos);
  if (valor < PRECO_MINIMO_CENTAVOS || valor > PRECO_MAXIMO_CENTAVOS) {
    throw PedidosErros.precoInvalido();
  }
  return Dinheiro.deCentavos(valor);
}
