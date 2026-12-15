import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { SegredosExtensaoPorta } from '../../aplicacao/portas/segredos-extensao.porta';

const BYTES_CODIGO = 32;

export class SegredosExtensaoNode implements SegredosExtensaoPorta {
  gerarCodigo(): { codigo: string; hash: string } {
    const codigo = randomBytes(BYTES_CODIGO).toString('base64url');
    return { codigo, hash: this.hash(codigo) };
  }

  hash(codigo: string): string {
    return createHash('sha256').update(codigo).digest('hex');
  }

  verificadorConfere(verificador: string, desafio: string): boolean {
    const calculado = createHash('sha256').update(verificador).digest();
    const esperado = Buffer.from(desafio, 'base64url');
    return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
  }
}
