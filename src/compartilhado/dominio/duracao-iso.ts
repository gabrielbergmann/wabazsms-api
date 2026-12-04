const DURACAO = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;

/**
 * Segundos de uma duração ISO 8601 só com dias, horas, minutos e segundos (ex.: `PT30M`,
 * `P1DT12H`); `null` se o texto não for nesse formato ou estiver vazio (`P`, `PT`).
 */
export function duracaoIsoEmSegundos(texto: string): number | null {
  const partes = DURACAO.exec(texto);
  if (partes === null || texto === 'P' || texto.endsWith('T')) return null;
  const numero = (indice: number): number => Number(partes[indice] ?? '0');
  return ((numero(1) * 24 + numero(2)) * 60 + numero(3)) * 60 + numero(4);
}
