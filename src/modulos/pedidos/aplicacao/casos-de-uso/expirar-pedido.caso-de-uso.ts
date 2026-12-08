import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { NOME_NIVEL } from '../../dominio/nivel';
import { textoExpirado } from '../../dominio/textos-notificacao';
import { CARTEIRA_PEDIDOS, type CarteiraPedidosPorta } from '../portas/carteira.porta';
import { NOTIFICADOR_PEDIDOS, type NotificadorPedidosPorta } from '../portas/notificador.porta';
import { NUMEROS_PORTA, type NumerosPorta } from '../portas/numeros.porta';
import { PEDIDO_REPOSITORIO, type PedidoRepositorio } from '../portas/pedido.repositorio';
import { RegistrarCodigoPedidoCasoDeUso } from './registrar-codigo-pedido.caso-de-uso';
import { RegistrosPedido } from './registros-pedido';

export type ResultadoExpiracao = 'EXPIRADO' | 'CONCLUIDO' | 'CODIGO_RECEBIDO' | 'IGNORADO';

/**
 * Fluxo 4 da spec 006 (job `expirar-pedido`, fim de tentativa sem troca e varredura).
 * Aguardando: cancela no fornecedor fora de transação; sem código, `EXPIRADO` com liberação
 * integral e aviso (RF16); com código, registra (RF10) e conclui se a janela acabou. Com
 * código e janela encerrada: `CONCLUIDO` e conclusão da tentativa na 005 (RF17).
 */
@Injectable()
export class ExpirarPedidoCasoDeUso {
  constructor(
    @Inject(PEDIDO_REPOSITORIO) private readonly pedidos: PedidoRepositorio,
    @Inject(NUMEROS_PORTA) private readonly numeros: NumerosPorta,
    @Inject(CARTEIRA_PEDIDOS) private readonly carteira: CarteiraPedidosPorta,
    @Inject(NOTIFICADOR_PEDIDOS) private readonly notificador: NotificadorPedidosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly registros: RegistrosPedido,
    private readonly registrarCodigo: RegistrarCodigoPedidoCasoDeUso,
  ) {}

  async executar(entrada: { pedidoId: string }): Promise<ResultadoExpiracao> {
    const pedido = await this.pedidos.buscarPorId(entrada.pedidoId);
    if (pedido === null) return 'IGNORADO';
    if (pedido.status === 'CODIGO_RECEBIDO') {
      return pedido.janelaEncerrada(this.relogio.agora()) ? this.concluir(pedido.id) : 'IGNORADO';
    }
    const tentativaId = pedido.tentativaAtualId;
    if (pedido.status !== 'AGUARDANDO_CODIGO' || tentativaId === null) return 'IGNORADO';

    const resultado = await this.numeros.cancelar(tentativaId, 'EXPIRACAO');
    if (resultado === 'CODIGO_JA_RECEBIDO') {
      await this.registrarCodigo.executar({ pedidoId: pedido.id, tentativaId });
      return pedido.janelaEncerrada(this.relogio.agora())
        ? this.concluir(pedido.id)
        : 'CODIGO_RECEBIDO';
    }

    const expirou = await this.transacao.emTransacao(async () => {
      const bloqueado = await this.pedidos.bloquearPorId(pedido.id);
      if (bloqueado?.tentativaAtualId !== tentativaId) return false;
      if (!bloqueado.expirar(this.relogio.agora())) return false;
      await this.carteira.liberar({
        organizacaoId: bloqueado.organizacaoId,
        pedidoId: bloqueado.id,
        descricao: `Pedido ${NOME_NIVEL[bloqueado.nivel]} expirado: valor liberado`,
        autor: { tipo: 'SISTEMA', id: null },
      });
      if (bloqueado.origem === 'APP') {
        await this.notificador.notificar({
          organizacaoId: bloqueado.organizacaoId,
          usuarioId: bloqueado.usuarioId,
          pedidoId: bloqueado.id,
          tipo: 'pedido.expirado',
          ...textoExpirado(bloqueado),
        });
      }
      await this.registros.gravar(bloqueado);
      return true;
    });
    return expirou ? 'EXPIRADO' : 'IGNORADO';
  }

  private async concluir(pedidoId: string): Promise<ResultadoExpiracao> {
    const tentativaId = await this.transacao.emTransacao(async () => {
      const bloqueado = await this.pedidos.bloquearPorId(pedidoId);
      if (bloqueado?.concluir(this.relogio.agora()) !== true) return null;
      await this.registros.gravar(bloqueado);
      return bloqueado.tentativaAtualId;
    });
    if (tentativaId === null) return 'IGNORADO';
    await this.numeros.concluir(tentativaId);
    return 'CONCLUIDO';
  }
}
