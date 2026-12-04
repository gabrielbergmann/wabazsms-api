import { Injectable } from '@nestjs/common';
import type { Relogio } from '../../aplicacao/relogio.porta';

@Injectable()
export class RelogioSistema implements Relogio {
  agora(): Date {
    return new Date();
  }
}
