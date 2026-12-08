/** Cor livre da identidade visual: só `#RRGGBB` (RF-LP-05: nunca CSS livre do cliente). */
const PADRAO_COR = /^#[0-9a-fA-F]{6}$/;

export function ehCorHex(valor: string): boolean {
  return PADRAO_COR.test(valor);
}

/** Forma canônica (minúsculas) da cor já validada, usada no CSS gerado. */
export function corCanonica(valor: string): string {
  return valor.toLowerCase();
}
