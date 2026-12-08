import { Injectable } from '@nestjs/common';
import { CapturarReservaCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/capturar-reserva.caso-de-uso';
import { EstornarCapturaCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/estornar-captura.caso-de-uso';
import { LiberarReservaCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/liberar-reserva.caso-de-uso';
import { ReservarSaldoCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/reservar-saldo.caso-de-uso';
import type {
  CarteiraPedidosPorta,
  EstornoCarteira,
  MovimentoPedido,
} from '../../aplicacao/portas/carteira.porta';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';

function referencia(pedidoId: string): { tipo: 'PEDIDO'; id: string } {
  return { tipo: 'PEDIDO', id: pedidoId };
}

function movimento(entrada: MovimentoPedido) {
  return {
    organizacaoId: entrada.organizacaoId,
    referencia: referencia(entrada.pedidoId),
    autor: entrada.autor,
    descricao: entrada.descricao,
  };
}

/** Movimentos do pedido no livro-caixa pelos casos de uso exportados pela carteira (004). */
@Injectable()
export class CarteiraPedidosAdaptador implements CarteiraPedidosPorta {
  constructor(
    private readonly reservarSaldo: ReservarSaldoCasoDeUso,
    private readonly capturarReserva: CapturarReservaCasoDeUso,
    private readonly liberarReserva: LiberarReservaCasoDeUso,
    private readonly estornarCaptura: EstornarCapturaCasoDeUso,
  ) {}

  async reservar(entrada: MovimentoPedido & { valor: Dinheiro }): Promise<void> {
    await this.reservarSaldo.executar({ ...movimento(entrada), valor: entrada.valor });
  }

  async capturar(entrada: MovimentoPedido): Promise<void> {
    await this.capturarReserva.executar(movimento(entrada));
  }

  async liberar(entrada: MovimentoPedido): Promise<void> {
    await this.liberarReserva.executar(movimento(entrada));
  }

  async estornar(
    entrada: Parameters<CarteiraPedidosPorta['estornar']>[0],
  ): Promise<EstornoCarteira> {
    const saida = await this.estornarCaptura.executar({
      organizacaoId: entrada.organizacaoId,
      referencia: referencia(entrada.pedidoId),
      valor: entrada.valor,
      motivo: entrada.motivo,
      autorUsuarioId: entrada.autorUsuarioId,
      ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
      ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
    });
    return { lancamentoId: saida.lancamentoIds[0] ?? '', saldoDisponivel: saida.saldoDisponivel };
  }
}
