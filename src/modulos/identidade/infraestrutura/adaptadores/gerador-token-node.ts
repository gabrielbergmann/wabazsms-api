import { createHash, randomBytes } from 'node:crypto';
import type { GeradorTokenPorta, TokenGerado } from '../../aplicacao/portas/gerador-token.porta';

const BYTES_TOKEN = 32;

/** Tokens opacos: 32 bytes aleatórios em base64url; guarda-se só o SHA-256. */
export class GeradorTokenNode implements GeradorTokenPorta {
  gerar(): TokenGerado {
    const token = randomBytes(BYTES_TOKEN).toString('base64url');
    return { token, hash: this.hash(token) };
  }

  hash(texto: string): string {
    return createHash('sha256').update(texto).digest('hex');
  }

  bytesAleatorios(quantidade: number): Uint8Array {
    return new Uint8Array(randomBytes(quantidade));
  }
}
