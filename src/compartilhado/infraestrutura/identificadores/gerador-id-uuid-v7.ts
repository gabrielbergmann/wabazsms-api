import { randomUUIDv7 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { GeradorId } from '../../aplicacao/gerador-id.porta';

/** UUID v7 nativo do Node 26.1+ (ADR-001.13 da spec 001). */
@Injectable()
export class GeradorIdUuidV7 implements GeradorId {
  gerar(): string {
    return randomUUIDv7();
  }
}
