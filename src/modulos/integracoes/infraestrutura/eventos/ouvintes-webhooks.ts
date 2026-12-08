import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PinoLogger } from 'nestjs-pino';
import {
  type EventoParaWebhooks,
  RegistrarEventoParaWebhooksCasoDeUso,
} from '../../aplicacao/casos-de-uso/registrar-evento-para-webhooks.caso-de-uso';

/**
 * Contrato dos eventos da 006 (`pedidos.eventos.ts`) e da 004 (`pagamentos.eventos.ts`),
 * repetido aqui porque a infraestrutura de um módulo não importa o domínio de outro (regra de
 * fronteiras). O teste `integracoes.contratos.spec.ts` confere nomes e campos.
 */
export const EVENTO_PEDIDO_NUMERO_OBTIDO = 'pedido.numero_obtido';
export const EVENTO_PEDIDO_CODIGO_RECEBIDO = 'pedido.codigo_recebido';
export const EVENTO_PEDIDO_CANCELADO = 'pedido.cancelado';
export const EVENTO_PEDIDO_EXPIRADO = 'pedido.expirado';
export const EVENTO_RECARGA_CONFIRMADA = 'carteira.recarga_confirmada';

export interface EventoPedidoPublicado {
  pedidoId: string;
  organizacaoId: string;
  ocorridoEm: Date;
}

export interface EventoRecargaPublicado {
  recargaId: string;
  organizacaoId: string;
  valorCentavos: bigint;
  saldoDisponivelCentavos: bigint;
  ocorridoEm: Date;
}

/**
 * Ouvintes dos cinco eventos do RF20 (Design técnico, Entrega passo 1). Rodam depois do
 * commit de quem publicou; falha aqui só vai para o log (o integrador reconcilia pela consulta
 * de pedidos, ver Riscos da spec). O log nunca leva o corpo do evento.
 */
@Injectable()
export class OuvintesWebhooks {
  constructor(
    private readonly registrar: RegistrarEventoParaWebhooksCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OuvintesWebhooks.name);
  }

  @OnEvent(EVENTO_PEDIDO_NUMERO_OBTIDO, { async: true, promisify: true })
  async aoObterNumero(evento: EventoPedidoPublicado): Promise<void> {
    await this.repassar(this.dePedido(EVENTO_PEDIDO_NUMERO_OBTIDO, evento));
  }

  @OnEvent(EVENTO_PEDIDO_CODIGO_RECEBIDO, { async: true, promisify: true })
  async aoReceberCodigo(evento: EventoPedidoPublicado): Promise<void> {
    await this.repassar(this.dePedido(EVENTO_PEDIDO_CODIGO_RECEBIDO, evento));
  }

  @OnEvent(EVENTO_PEDIDO_CANCELADO, { async: true, promisify: true })
  async aoCancelar(evento: EventoPedidoPublicado): Promise<void> {
    await this.repassar(this.dePedido(EVENTO_PEDIDO_CANCELADO, evento));
  }

  @OnEvent(EVENTO_PEDIDO_EXPIRADO, { async: true, promisify: true })
  async aoExpirar(evento: EventoPedidoPublicado): Promise<void> {
    await this.repassar(this.dePedido(EVENTO_PEDIDO_EXPIRADO, evento));
  }

  @OnEvent(EVENTO_RECARGA_CONFIRMADA, { async: true, promisify: true })
  async aoConfirmarRecarga(evento: EventoRecargaPublicado): Promise<void> {
    await this.repassar({
      tipo: EVENTO_RECARGA_CONFIRMADA,
      organizacaoId: evento.organizacaoId,
      recargaId: evento.recargaId,
      valorCentavos: Number(evento.valorCentavos),
      saldoDisponivelCentavos: Number(evento.saldoDisponivelCentavos),
      ocorridoEm: evento.ocorridoEm,
    });
  }

  private dePedido(
    tipo:
      | typeof EVENTO_PEDIDO_NUMERO_OBTIDO
      | typeof EVENTO_PEDIDO_CODIGO_RECEBIDO
      | typeof EVENTO_PEDIDO_CANCELADO
      | typeof EVENTO_PEDIDO_EXPIRADO,
    evento: EventoPedidoPublicado,
  ): EventoParaWebhooks {
    return {
      tipo,
      organizacaoId: evento.organizacaoId,
      pedidoId: evento.pedidoId,
      ocorridoEm: evento.ocorridoEm,
    };
  }

  private async repassar(evento: EventoParaWebhooks): Promise<void> {
    try {
      await this.registrar.executar(evento);
    } catch (erro) {
      this.logger.error(
        { err: erro, tipo: evento.tipo, organizacaoId: evento.organizacaoId },
        'falha ao registrar entregas de webhook',
      );
    }
  }
}
