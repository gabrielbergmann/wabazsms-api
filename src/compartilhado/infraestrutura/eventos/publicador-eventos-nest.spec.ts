import { describe, expect, it, jest } from '@jest/globals';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { GerenciadorTransacao } from '../../aplicacao/gerenciador-transacao.porta';
import { EventoDominio } from '../../dominio/evento-dominio';
import { PublicadorEventosNest } from './publicador-eventos-nest';

class PedidoCriadoEvento extends EventoDominio {
  static readonly NOME = 'pedidos.criado';
  readonly nome = PedidoCriadoEvento.NOME;

  constructor(readonly pedidoId: string) {
    super(new Date('2026-12-03T00:00:00Z'));
  }
}

describe('PublicadorEventosNest', () => {
  it('entrega os eventos pelo nome, so quando a transacao confirma', async () => {
    const acoes: (() => void | Promise<void>)[] = [];
    const transacao: GerenciadorTransacao = {
      emTransacao: (operacao) => operacao(),
      aposConfirmar: (acao) => acoes.push(acao),
    };
    const emissor = new EventEmitter2();
    const ouvinte = jest.fn();
    emissor.on(PedidoCriadoEvento.NOME, ouvinte);

    new PublicadorEventosNest(emissor, transacao).publicar(
      new PedidoCriadoEvento('p1'),
      new PedidoCriadoEvento('p2'),
    );
    expect(ouvinte).not.toHaveBeenCalled();

    for (const acao of acoes) {
      await acao();
    }
    expect(ouvinte).toHaveBeenCalledTimes(2);
    expect(ouvinte).toHaveBeenCalledWith(expect.objectContaining({ pedidoId: 'p1' }));
  });
});
