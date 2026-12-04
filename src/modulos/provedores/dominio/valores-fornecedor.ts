const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;

/**
 * Converte o valor decimal do fornecedor ("4.5", 1.65, "463.02") em centavos inteiros pelo
 * texto, sem ponto flutuante. Casas além da segunda são arredondadas para cima (custo) ou para
 * baixo (saldo). Formato estranho (vírgula, notação científica) devolve `null`.
 */
export function decimalParaCentavos(
  valor: string | number,
  arredondamento: 'cima' | 'baixo',
): bigint | null {
  const texto = typeof valor === 'number' ? String(valor) : valor.trim();
  const partes = DECIMAL.exec(texto);
  if (partes === null) return null;
  const negativo = partes[1] === '-';
  const fracao = partes[3] ?? '';
  let centavos = BigInt(partes[2] ?? '0') * 100n + BigInt(fracao.slice(0, 2).padEnd(2, '0'));
  const sobra = /[1-9]/.test(fracao.slice(2));
  if (sobra && arredondamento === 'cima' && !negativo) centavos += 1n;
  if (sobra && arredondamento === 'baixo' && negativo) centavos += 1n;
  return negativo ? -centavos : centavos;
}

/**
 * Número do Brasil em E.164 (`+55` + DDD + número). Aceita com ou sem o 55 e com pontuação.
 * Devolve `null` se não parecer um número brasileiro.
 */
export function normalizarTelefoneBrasil(valor: string): string | null {
  const digitos = valor.replace(/\D/g, '');
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) {
    return `+${digitos}`;
  }
  if (digitos.length === 10 || digitos.length === 11) return `+55${digitos}`;
  return null;
}
