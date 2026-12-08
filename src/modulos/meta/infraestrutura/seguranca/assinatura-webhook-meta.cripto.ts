import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { AssinaturaWebhookMetaPorta } from '../../aplicacao/portas/webhook-meta.porta';

const PREFIXO = 'sha256=';

function iguais(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * `X-Hub-Signature-256: sha256=<hex>`: HMAC-SHA256 do corpo bruto com o app secret, comparado
 * em tempo constante (RF26, guia). Sem app secret (integração desativada), nada confere.
 */
export class AssinaturaWebhookMetaCripto implements AssinaturaWebhookMetaPorta {
  constructor(private readonly appSecret: string | null) {}

  confere(corpoBruto: Uint8Array, cabecalho: string | undefined): boolean {
    if (this.appSecret === null || cabecalho?.startsWith(PREFIXO) !== true) return false;
    const hex = cabecalho.slice(PREFIXO.length);
    if (!/^[0-9a-f]{64}$/i.test(hex)) return false;
    const esperada = createHmac('sha256', this.appSecret).update(corpoBruto).digest();
    return iguais(Buffer.from(hex, 'hex'), esperada);
  }

  resumo(corpoBruto: Uint8Array): string {
    return createHash('sha256').update(corpoBruto).digest('hex');
  }

  tokenConfere(recebido: string, esperado: string): boolean {
    // Compara os resumos: tamanhos iguais sempre, sem vazar o tamanho do token pelo tempo.
    const resumo = (texto: string): Buffer => createHash('sha256').update(texto).digest();
    return iguais(resumo(recebido), resumo(esperado));
  }
}
