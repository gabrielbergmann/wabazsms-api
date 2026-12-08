import { randomInt } from 'node:crypto';
import type { GeradorPinPorta } from '../../aplicacao/portas/gerador-pin.porta';

/** PIN de seis dígitos do gerador criptográfico do Node (DP-04, ADR-006). */
export class GeradorPinCripto implements GeradorPinPorta {
  gerar(): string {
    return String(randomInt(0, 1_000_000)).padStart(6, '0');
  }
}
