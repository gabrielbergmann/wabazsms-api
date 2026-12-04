import type { HmacSha1 } from '../../dominio/totp';

export const HMAC_PORTA = Symbol('HMAC_PORTA');

/** Primitiva HMAC-SHA1 do TOTP, implementada com `node:crypto` na infraestrutura. */
export type HmacPorta = HmacSha1;
