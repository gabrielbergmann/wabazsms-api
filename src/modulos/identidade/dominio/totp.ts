/** HMAC-SHA1 fornecido de fora do domínio (o domínio não importa `node:crypto`). */
export interface HmacSha1 {
  calcular(chave: Uint8Array, mensagem: Uint8Array): Uint8Array;
}

export const TOTP_DIGITOS = 6;
export const TOTP_PASSO_SEGUNDOS = 30;
/** Tamanho do segredo: 160 bits (RFC 4226 recomenda 160). */
export const TOTP_SEGREDO_BYTES = 20;
/** Tolerância de relógio: aceita o passo anterior e o seguinte. */
const TOLERANCIA_PASSOS = 1n;

const FORMATO_CODIGO = /^\d{6}$/;

function passoEmBytes(passo: bigint): Uint8Array {
  const bytes = new Uint8Array(8);
  let resto = passo;
  for (let indice = 7; indice >= 0; indice--) {
    bytes[indice] = Number(resto & 0xffn);
    resto >>= 8n;
  }
  return bytes;
}

/**
 * TOTP da RFC 6238 com HMAC-SHA1, 6 dígitos e passo de 30 s (ADR-006 da spec 002), com
 * recusa de reuso pelo último passo aceito.
 */
export class Totp {
  constructor(private readonly hmac: HmacSha1) {}

  passoDe(agora: Date): bigint {
    return BigInt(Math.floor(agora.getTime() / 1000 / TOTP_PASSO_SEGUNDOS));
  }

  /** Código do passo, com `digitos` casas (os vetores da RFC usam 8). */
  gerar(segredo: Uint8Array, passo: bigint, digitos: number = TOTP_DIGITOS): string {
    const hash = this.hmac.calcular(segredo, passoEmBytes(passo));
    const deslocamento = (hash[hash.length - 1] ?? 0) & 0x0f;
    const binario =
      (((hash[deslocamento] ?? 0) & 0x7f) << 24) |
      (((hash[deslocamento + 1] ?? 0) & 0xff) << 16) |
      (((hash[deslocamento + 2] ?? 0) & 0xff) << 8) |
      ((hash[deslocamento + 3] ?? 0) & 0xff);
    return String(binario % 10 ** digitos).padStart(digitos, '0');
  }

  /**
   * Devolve o passo aceito, ou `null` se o código não confere ou já foi usado (passo menor ou
   * igual ao último passo aceito).
   */
  verificar(
    segredo: Uint8Array,
    codigo: string,
    agora: Date,
    ultimoPassoUsado: bigint | null,
  ): bigint | null {
    if (!FORMATO_CODIGO.test(codigo)) return null;
    const atual = this.passoDe(agora);
    for (let desvio = -TOLERANCIA_PASSOS; desvio <= TOLERANCIA_PASSOS; desvio++) {
      const passo = atual + desvio;
      if (ultimoPassoUsado !== null && passo <= ultimoPassoUsado) continue;
      if (comparar(this.gerar(segredo, passo), codigo)) return passo;
    }
    return null;
  }
}

/** Comparação sem atalho (tempo independente da posição da diferença). */
function comparar(a: string, b: string): boolean {
  // Tamanhos diferentes já deixam a diferença diferente de zero (sem desvio antecipado).
  let diferenca = a.length ^ b.length;
  for (let indice = 0; indice < a.length; indice++) {
    diferenca |= a.charCodeAt(indice) ^ b.charCodeAt(indice);
  }
  return diferenca === 0;
}

/** URI `otpauth://` para o QR Code desenhado pelo app. */
export function montarUriOtpauth(emissor: string, conta: string, segredoBase32: string): string {
  const rotulo = `${encodeURIComponent(emissor)}:${encodeURIComponent(conta)}`;
  const parametros = new URLSearchParams({
    secret: segredoBase32,
    issuer: emissor,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITOS),
    period: String(TOTP_PASSO_SEGUNDOS),
  });
  return `otpauth://totp/${rotulo}?${parametros.toString()}`;
}
