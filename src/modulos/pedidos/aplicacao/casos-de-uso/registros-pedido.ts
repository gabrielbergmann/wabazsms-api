import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  PUBLICADOR_EVENTOS,
  type PublicadorEventos,
} from '../../../../compartilhado/aplicacao/publicador-eventos.porta';
import {
  PUBLICADOR_TEMPO_REAL,
  type PublicadorTempoReal,
} from '../../../../compartilhado/aplicacao/tempo-real.porta';
import type { Pedido } from '../../dominio/pedido.entidade';
import {
  EVENTO_PEDIDO_REPOSITORIO,
  type EventoPedidoRepositorio,
} from '../portas/evento-pedido.repositorio';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';

/**
 * Persistência comum das transições (fluxos da spec 006): grava o pedido e as etapas novas da
 * linha do tempo na transação corrente e, depois do commit, publica os eventos de domínio e um
 * só `pedido.atualizado` `{ id }` por pedido e transação (RF25).
 */
@Injectable()
export class RegistrosPedido {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(EVENTO_PEDIDO_REPOSITORIO) private readonly eventos: EventoPedidoRepositorio,
    @Inject(PUBLICADOR_EVENTOS) private readonly publicador: PublicadorEventos,
    @Inject(PUBLICADOR_TEMPO_REAL) private readonly tempoReal: PublicadorTempoReal,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
  ) {}

  /** Chame dentro de transação. `novo` insere o pedido; senão, atualiza. */
  async gravar(pedido: Pedido, novo = false): Promise<void> {
    if (novo) await this.pedidos.inserir(pedido);
    else await this.pedidos.salvar(pedido);
    const { linhaDoTempo, eventos } = pedido.retirarRegistros();
    if (linhaDoTempo.length > 0) {
      await this.eventos.inserir(
        linhaDoTempo.map((evento) => ({
          ...evento,
          id: this.geradorId.gerar(),
          pedidoId: pedido.id,
        })),
      );
    }
    if (eventos.length > 0) this.publicador.publicar(...eventos);
    this.publicarAtualizado(pedido);
  }

  private publicarAtualizado(pedido: Pedido): void {
    const organizacaoId = pedido.organizacaoId;
    const id = pedido.id;
    this.transacao.aposConfirmar(
      () => this.tempoReal.publicar(organizacaoId, { tipo: 'pedido.atualizado', dados: { id } }),
      `pedido.atualizado:${id}`,
    );
  }
}
