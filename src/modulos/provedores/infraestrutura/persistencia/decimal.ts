/** `"5.432100"` (6 casas, como o Postgres devolve `decimal(12,6)`) → `5_432_100n`. */
export function decimalParaMicro(texto: string): bigint {
  const [inteiros = '0', fracao = ''] = texto.split('.');
  return BigInt(inteiros) * 1_000_000n + BigInt(fracao.padEnd(6, '0').slice(0, 6));
}
