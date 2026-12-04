import { Injectable } from '@nestjs/common';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import {
  type EntradaMovimento,
  MovimentacaoCarteira,
  type SaidaMovimento,
} from './movimentacao-carteira';

export interface EntradaReservarSaldo extends EntradaMovimento {
  valor: Dinheiro;
  descricao: string;
}

/**
 * RF05: reserva um valor para uma referência (pedido). Exportado para a 006. Repetir com o
 * mesmo valor devolve a reserva existente; saldo insuficiente recusa com `faltaCentavos`.
 */
@Injectable()
export class ReservarSaldoCasoDeUso {
  constructor(private readonly movimentacao: MovimentacaoCarteira) {}

  async executar(entrada: EntradaReservarSaldo): Promise<SaidaMovimento> {
    return this.movimentacao.movimentar(entrada, (carteira, daReferencia, contexto) =>
      carteira.reservar(
        { valor: entrada.valor, referencia: entrada.referencia, descricao: entrada.descricao },
        daReferencia,
        contexto,
      ),
    );
  }
}
