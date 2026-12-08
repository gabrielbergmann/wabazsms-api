import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { NOME_NIVEL } from '../../dominio/nivel';
import type { ResultadoCodigo } from '../../dominio/pedido.entidade';
import { textoCodigoRecebido } from '../../dominio/textos-notificacao';
import { CARTEIRA_PEDIDOS, type CarteiraPedidosPorta } from '../portas/carteira.porta';
import { NOTIFICADOR_PEDIDOS, type NotificadorPedidosPorta } from '../portas/notificador.porta';
import { NUMEROS_PORTA, type NumerosPorta } from '../portas/numeros.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { RegistrosPedido } from './registros-pedido';

export type ResultadoRegistroCodigo = ResultadoCodigo | 'SEM_CODIGO' | 'SEM_PEDIDO';

/**
 * Fluxo 2 da spec 006 (RF10 a RF12, RF26): lê o código da tentativa na 005 e, com o pedido
 * bloqueado, aplica a transição. O primeiro código captura a reserva (idempotente) e avisa quem
 * criou o pedido no app; um código diferente depois é novo SMS, sem cobrança; o resto é
 * ignorado com log `warn`, sem o código.
 */
@Injectable()
export class RegistrarCodigoPedidoCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(CARTEIRA_PEDIDOS) private readonly carteira: CarteiraPedidosPorta,
    @Inject(NOTIFICADOR_PEDIDOS) private readonly notificador: NotificadorPedidosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly registros: RegistrosPedido,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RegistrarCodigoPedidoCasoDeUso.name);
  }

  async executar(entrada: {
    pedidoId: string;
    tentativaId: string;
  }): Promise<ResultadoRegistroCodigo> {
    const tentativa = await this.numeros.consultarTentativa(entrada.tentativaId);
    const codigo = tentativa.codigo;
    if (codigo === null) return 'SEM_CODIGO';

    return this.transacao.emTransacao(async () => {
      const pedido = await this.pedidos.bloquearPorId(entrada.pedidoId);
      if (pedido === null) return 'SEM_PEDIDO';
      const agora = this.relogio.agora();
      const recebidoEm =
        pedido.status === 'AGUARDANDO_CODIGO' ? (tentativa.codigoRecebidoEm ?? agora) : agora;
      const resultado = pedido.registrarCodigo(codigo, entrada.tentativaId, recebidoEm);
      if (resultado === 'IGNORADO') {
        if (
          pedido.status !== 'CODIGO_RECEBIDO' ||
          pedido.tentativaAtualId !== entrada.tentativaId
        ) {
          this.logger.warn(
            {
              pedidoId: pedido.id,
              tentativaId: entrada.tentativaId,
              tentativaAtualId: pedido.tentativaAtualId,
              status: pedido.status,
            },
            'codigo ignorado: pedido finalizado ou tentativa que nao e a atual',
          );
        }
        return resultado;
      }
      if (resultado === 'PRIMEIRO') {
        await this.carteira.capturar({
          organizacaoId: pedido.organizacaoId,
          pedidoId: pedido.id,
          descricao: `Pedido ${NOME_NIVEL[pedido.nivel]}: código recebido`,
          autor: { tipo: 'SISTEMA', id: null },
        });
        if (pedido.origem === 'APP') {
          await this.notificador.notificar({
            organizacaoId: pedido.organizacaoId,
            usuarioId: pedido.usuarioId,
            pedidoId: pedido.id,
            tipo: 'pedido.codigo_recebido',
            ...textoCodigoRecebido(pedido),
          });
        }
      }
      await this.registros.gravar(pedido);
      return resultado;
    });
  }
}
