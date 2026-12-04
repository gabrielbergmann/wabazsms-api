import { createHash, randomBytes } from 'node:crypto';
import type { GeradorTokenPorta, TokenConvite } from '../../aplicacao/portas/gerador-token.porta';

const BYTES_TOKEN = 32;

/** Token de convite com 256 bits (RNF04): base64url no link, SHA-256 no banco. */
export class GeradorTokenConviteNode implements GeradorTokenPorta {
  gerar(): TokenConvite {
    const token = randomBytes(BYTES_TOKEN).toString('base64url');
    return { token, hash: this.hash(token) };
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
