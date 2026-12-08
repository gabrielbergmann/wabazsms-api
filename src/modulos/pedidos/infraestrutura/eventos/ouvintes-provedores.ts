import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PinoLogger } from 'nestjs-pino';
import { EncerrarTentativaPedidoCasoDeUso } from '../../aplicacao/casos-de-uso/encerrar-tentativa-pedido.caso-de-uso';
import { RegistrarCodigoPedidoCasoDeUso } from '../../aplicacao/casos-de-uso/registrar-codigo-pedido.caso-de-uso';

/**
 * Contrato dos eventos da 005 (`provedores.eventos.ts`), repetido aqui porque a infraestrutura
 * de um módulo não importa o domínio de outro (regra de fronteiras). O teste de integração
 * confere os nomes.
 */
export const EVENTO_CODIGO_RECEBIDO = 'provedores.codigo_recebido';
export const EVENTO_TENTATIVA_ENCERRADA = 'provedores.tentativa_encerrada';

export interface EventoTentativaProvedor {
  tentativaId: string;
  pedidoId: string;
  organizacaoId: string;
}

/**
 * Eventos da 005 publicados depois do commit (ADR-008). Falha aqui só vai para o log: a
 * varredura (RF31) aplica o que o evento não aplicou.
 */
@Injectable()
export class OuvintesProvedoresPedidos {
  constructor(
    private readonly registrarCodigo: RegistrarCodigoPedidoCasoDeUso,
    private readonly encerrarTentativa: EncerrarTentativaPedidoCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OuvintesProvedoresPedidos.name);
  }

  @OnEvent(EVENTO_CODIGO_RECEBIDO, { async: true, promisify: true })
  async aoReceberCodigo(evento: EventoTentativaProvedor): Promise<void> {
    try {
      await this.registrarCodigo.executar({
        pedidoId: evento.pedidoId,
        tentativaId: evento.tentativaId,
      });
    } catch (erro) {
      this.logger.error(
        { err: erro, pedidoId: evento.pedidoId, tentativaId: evento.tentativaId },
        'falha ao aplicar o codigo recebido no pedido',
      );
    }
  }

  @OnEvent(EVENTO_TENTATIVA_ENCERRADA, { async: true, promisify: true })
  async aoEncerrarTentativa(evento: EventoTentativaProvedor): Promise<void> {
    try {
      await this.encerrarTentativa.executar({
        pedidoId: evento.pedidoId,
        tentativaId: evento.tentativaId,
        origem: 'PROVEDOR',
      });
    } catch (erro) {
      this.logger.error(
        { err: erro, pedidoId: evento.pedidoId, tentativaId: evento.tentativaId },
        'falha ao tratar a tentativa encerrada pelo fornecedor',
      );
    }
  }
}
