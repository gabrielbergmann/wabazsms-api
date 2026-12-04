export const GERADOR_ID = Symbol('GERADOR_ID');

/** Gera identificadores UUID v7 (ADR-015 do produto). */
export interface GeradorId {
  gerar(): string;
}
