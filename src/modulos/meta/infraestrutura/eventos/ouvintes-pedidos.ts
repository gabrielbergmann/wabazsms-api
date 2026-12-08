import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PinoLogger } from 'nestjs-pino';
import { SinalizarAtivacaoPedidoCasoDeUso } from '../../aplicacao/casos-de-uso/sinalizar-ativacao-pedido.caso-de-uso';

/**
 * Contrato dos eventos da 006 (`pedidos.eventos.ts`), repetido aqui porque a infraestrutura de
 * um módulo não importa o domínio de outro (regra de fronteiras). O teste de integração
 * confere os nomes.
 */
export const EVENTO_PEDIDO_NUMERO_OBTIDO = 'pedido.numero_obtido';
export const EVENTO_PEDIDO_CODIGO_RECEBIDO = 'pedido.codigo_recebido';
export const EVENTO_PEDIDO_CANCELADO = 'pedido.cancelado';
export const EVENTO_PEDIDO_EXPIRADO = 'pedido.expirado';
export const EVENTO_PEDIDO_CONCLUIDO = 'pedido.concluido';

export interface EventoPedido {
  pedidoId: string;
}

/**
 * Eventos de pedido publicados depois do commit (spec 007, Sequência passo 2). Só enfileiram o
 * próximo passo; falha aqui vai para o log e a varredura das ativações cobre o evento perdido.
 */
@Injectable()
export class OuvintesPedidosMeta {
  constructor(
    private readonly sinalizar: SinalizarAtivacaoPedidoCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OuvintesPedidosMeta.name);
  }

  @OnEvent(EVENTO_PEDIDO_NUMERO_OBTIDO, { async: true, promisify: true })
  async aoObterNumero(evento: EventoPedido): Promise<void> {
    await this.sinalizarPedido(evento, EVENTO_PEDIDO_NUMERO_OBTIDO);
  }

  @OnEvent(EVENTO_PEDIDO_CODIGO_RECEBIDO, { async: true, promisify: true })
  async aoReceberCodigo(evento: EventoPedido): Promise<void> {
    await this.sinalizarPedido(evento, EVENTO_PEDIDO_CODIGO_RECEBIDO);
  }

  @OnEvent(EVENTO_PEDIDO_CANCELADO, { async: true, promisify: true })
  async aoCancelar(evento: EventoPedido): Promise<void> {
    await this.sinalizarPedido(evento, EVENTO_PEDIDO_CANCELADO);
  }

  @OnEvent(EVENTO_PEDIDO_EXPIRADO, { async: true, promisify: true })
  async aoExpirar(evento: EventoPedido): Promise<void> {
    await this.sinalizarPedido(evento, EVENTO_PEDIDO_EXPIRADO);
  }

  @OnEvent(EVENTO_PEDIDO_CONCLUIDO, { async: true, promisify: true })
  async aoConcluir(evento: EventoPedido): Promise<void> {
    await this.sinalizarPedido(evento, EVENTO_PEDIDO_CONCLUIDO);
  }

  private async sinalizarPedido(evento: EventoPedido, nome: string): Promise<void> {
    try {
      await this.sinalizar.executar({ pedidoId: evento.pedidoId });
    } catch (erro) {
      this.logger.error(
        { err: erro, pedidoId: evento.pedidoId, evento: nome },
        'falha ao sinalizar a ativacao do pedido',
      );
    }
  }
}
