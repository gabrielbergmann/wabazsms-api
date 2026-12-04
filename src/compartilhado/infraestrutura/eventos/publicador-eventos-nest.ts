import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../aplicacao/gerenciador-transacao.porta';
import type { PublicadorEventos } from '../../aplicacao/publicador-eventos.porta';
import type { EventoDominio } from '../../dominio/evento-dominio';

/**
 * Barramento em processo com @nestjs/event-emitter (ADR-001.7 da spec 001). Ouvintes usam
 * `@OnEvent(MeuEvento.NOME)`. Dentro de transação, a entrega só ocorre depois do commit.
 */
@Injectable()
export class PublicadorEventosNest implements PublicadorEventos {
  constructor(
    private readonly emissor: EventEmitter2,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
  ) {}

  publicar(...eventos: EventoDominio[]): void {
    this.transacao.aposConfirmar(async () => {
      for (const evento of eventos) {
        await this.emissor.emitAsync(evento.nome, evento);
      }
    });
  }
}
