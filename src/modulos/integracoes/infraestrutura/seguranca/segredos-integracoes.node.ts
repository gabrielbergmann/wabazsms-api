import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { SegredosIntegracoesPorta } from '../../aplicacao/portas/segredos-integracoes.porta';

const FORMATO_HASH = /^[0-9a-f]{64}$/;

const sha256 = (texto: string): Buffer => createHash('sha256').update(texto, 'utf8').digest();

/**
 * Segredos da spec 009 com `node:crypto` (ADR-002): prefixo de 6 bytes em hex, segredo de 32
 * bytes em base64url, SHA-256 comparado com `timingSafeEqual`.
 */
@Injectable()
export class SegredosIntegracoesNode implements SegredosIntegracoesPorta {
  gerarPrefixoChave(): string {
    return randomBytes(6).toString('hex');
  }

  gerarSegredoChave(): string {
    return randomBytes(32).toString('base64url');
  }

  hashSegredoChave(segredo: string): string {
    return sha256(segredo).toString('hex');
  }

  segredoConfere(segredo: string, hashGuardado: string): boolean {
    const calculado = sha256(segredo);
    // Hash guardado fora do formato compara com zeros: mesmo tempo, nunca confere.
    const guardado = FORMATO_HASH.test(hashGuardado)
      ? Buffer.from(hashGuardado, 'hex')
      : Buffer.alloc(calculado.length);
    return timingSafeEqual(calculado, guardado) && FORMATO_HASH.test(hashGuardado);
  }

  gerarSegredoWebhook(): string {
    return `whsec_${randomBytes(32).toString('base64url')}`;
  }
}
