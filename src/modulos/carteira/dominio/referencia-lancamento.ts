/**
 * O que originou o lançamento (spec 004). Novas origens entram nesta lista: o par
 * `(tipo do lançamento, tipo da referência, id da referência)` é único no livro-caixa (RF04).
 */
export const TIPOS_REFERENCIA = ['RECARGA', 'PEDIDO', 'LANDING_PUBLICACAO', 'AJUSTE'] as const;

export type TipoReferencia = (typeof TIPOS_REFERENCIA)[number];

export interface ReferenciaLancamento {
  tipo: TipoReferencia;
  /** UUID do recurso de origem (recarga, pedido, publicação ou o próprio ajuste). */
  id: string;
}

export function ehMesmaReferencia(a: ReferenciaLancamento, b: ReferenciaLancamento): boolean {
  return a.tipo === b.tipo && a.id === b.id;
}
