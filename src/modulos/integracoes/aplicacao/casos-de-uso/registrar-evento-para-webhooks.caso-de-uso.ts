import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { type DadosEventoWebhook, serializarCorpoEvento } from '../../dominio/corpo-evento-webhook';
import { EntregaWebhook } from '../../dominio/entrega-webhook.entidade';
import type { TipoEventoWebhook } from '../../dominio/tipo-evento-webhook';
import {
  AGENDADOR_WEBHOOKS,
  type AgendadorWebhooksPorta,
} from '../portas/agendador-webhooks.porta';
import {
  ENTREGA_WEBHOOK_REPOSITORIO,
  type EntregaWebhookRepositorio,
} from '../portas/entrega-webhook.repositorio';
import {
  PEDIDOS_INTEGRACOES,
  type PedidosIntegracoesPorta,
} from '../portas/pedidos-integracoes.porta';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';

type TipoEventoPedidoWebhook = Exclude<TipoEventoWebhook, 'carteira.recarga_confirmada'>;

/** Evento de domínio já confirmado (a 001 publica depois do commit). */
export type EventoParaWebhooks =
  | {
      tipo: TipoEventoPedidoWebhook;
      organizacaoId: string;
      pedidoId: string;
      ocorridoEm: Date;
    }
  | {
      tipo: 'carteira.recarga_confirmada';
      organizacaoId: string;
      recargaId: string;
      valorCentavos: number;
      saldoDisponivelCentavos: number;
      ocorridoEm: Date;
    };

/**
 * RF20 (Design técnico, Entrega passo 1): uma entrega por webhook ativo inscrito, com o mesmo
 * `eventoId` e o corpo serializado uma vez (ADR-007). O evento de origem é único por webhook:
 * o mesmo evento publicado de novo não cria outra entrega.
 */
@Injectable()
export class RegistrarEventoParaWebhooksCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(ENTREGA_WEBHOOK_REPOSITORIO) private readonly entregas: EntregaWebhookRepositorio,
    @Inject(PEDIDOS_INTEGRACOES) private readonly pedidos: PedidosIntegracoesPorta,
    @Inject(AGENDADOR_WEBHOOKS) private readonly agendador: AgendadorWebhooksPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RegistrarEventoParaWebhooksCasoDeUso.name);
  }

  /** Devolve quantas entregas foram criadas. */
  async executar(evento: EventoParaWebhooks): Promise<number> {
    const inscritos = await this.webhooks.inscritosAtivos(evento.organizacaoId, evento.tipo);
    if (inscritos.length === 0) return 0;
    const dados = await this.dados(evento);
    if (dados === null) return 0;

    const eventoId = this.geradorId.gerar();
    const recursoId =
      evento.tipo === 'carteira.recarga_confirmada' ? evento.recargaId : evento.pedidoId;
    const eventoOrigem = `${evento.tipo}:${recursoId}:${evento.ocorridoEm.toISOString()}`;
    const corpo = serializarCorpoEvento({
      eventoId,
      organizacaoId: evento.organizacaoId,
      criadoEm: evento.ocorridoEm,
      dados,
    });
    const criadas = await this.transacao.emTransacao(async () => {
      const agora = this.relogio.agora();
      let quantidade = 0;
      for (const webhook of inscritos) {
        const entrega = EntregaWebhook.criar({
          id: this.geradorId.gerar(),
          organizacaoId: evento.organizacaoId,
          webhookId: webhook.id,
          eventoId,
          eventoOrigem,
          tipoEvento: evento.tipo,
          corpo,
          agora,
        });
        if (!(await this.entregas.inserirSeNova(entrega))) continue;
        quantidade += 1;
        this.transacao.aposConfirmar(() => this.agendador.entregar(entrega.id));
      }
      return quantidade;
    });
    if (criadas > 0) {
      this.logger.info(
        { tipo: evento.tipo, eventoId, entregas: criadas },
        'entregas de webhook criadas',
      );
    }
    return criadas;
  }

  private async dados(evento: EventoParaWebhooks): Promise<DadosEventoWebhook | null> {
    if (evento.tipo === 'carteira.recarga_confirmada') {
      return {
        tipo: evento.tipo,
        recarga: {
          id: evento.recargaId,
          valorCentavos: evento.valorCentavos,
          confirmadaEm: evento.ocorridoEm,
          saldoDisponivelCentavos: evento.saldoDisponivelCentavos,
        },
      };
    }
    const pedido = await this.pedidos.paraEvento(evento.pedidoId);
    if (pedido === null) {
      this.logger.warn(
        { tipo: evento.tipo, pedidoId: evento.pedidoId },
        'pedido do evento nao encontrado',
      );
      return null;
    }
    return { tipo: evento.tipo, pedido };
  }
}
