import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { TokenWebhookPorta } from '../../aplicacao/portas/token-webhook.porta';

/** Token de 32 bytes em base64url (43 caracteres); no banco, só o SHA-256 em hex (RF28). */
@Injectable()
export class TokenWebhookCripto implements TokenWebhookPorta {
  gerar(): { token: string; hash: string } {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: resumo(token) };
  }

  confere(token: string, hash: string): boolean {
    const recebido = Buffer.from(resumo(token), 'hex');
    const guardado = Buffer.from(hash, 'hex');
    return recebido.length === guardado.length && timingSafeEqual(recebido, guardado);
  }
}

function resumo(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
