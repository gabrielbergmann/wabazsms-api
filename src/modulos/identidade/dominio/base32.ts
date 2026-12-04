/** Base32 da RFC 4648 (alfabeto `A-Z2-7`), usado pelo segredo TOTP e pelos códigos de recuperação. */
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Codifica sem `=` de preenchimento (formato aceito pelos aplicativos autenticadores). */
export function codificarBase32(bytes: Uint8Array): string {
  let saida = '';
  let acumulado = 0;
  let bits = 0;
  for (const byte of bytes) {
    acumulado = ((acumulado << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      saida += ALFABETO.charAt((acumulado >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  if (bits > 0) {
    saida += ALFABETO.charAt((acumulado << (5 - bits)) & 31);
  }
  return saida;
}

/** Decodifica ignorando maiúsculas/minúsculas e `=`; devolve `null` se houver caractere inválido. */
export function decodificarBase32(texto: string): Uint8Array | null {
  const limpo = texto.toUpperCase().replace(/=+$/, '');
  const bytes: number[] = [];
  let acumulado = 0;
  let bits = 0;
  for (const caractere of limpo) {
    const valor = ALFABETO.indexOf(caractere);
    if (valor === -1) return null;
    acumulado = ((acumulado << 5) | valor) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bytes.push((acumulado >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Uint8Array.from(bytes);
}
