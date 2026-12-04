import { createHmac } from 'node:crypto';
import type { HmacPorta } from '../../aplicacao/portas/hmac.porta';

/** HMAC-SHA1 do TOTP (RFC 6238), com `node:crypto`. */
export class HmacNode implements HmacPorta {
  calcular(chave: Uint8Array, mensagem: Uint8Array): Uint8Array {
    return new Uint8Array(createHmac('sha1', chave).update(mensagem).digest());
  }
}
