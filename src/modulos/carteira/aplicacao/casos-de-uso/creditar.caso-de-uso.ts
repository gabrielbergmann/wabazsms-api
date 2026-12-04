import { Injectable } from '@nestjs/common';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import {
  type EntradaMovimento,
  MovimentacaoCarteira,
  type SaidaMovimento,
} from './movimentacao-carteira';

export interface EntradaCreditar extends EntradaMovimento {
  valor: Dinheiro;
  descricao: string;
}

/**
 * Crédito na carteira (recarga confirmada). Exportado para `pagamentos`; uma vez por
 * referência (RF23): repetir devolve o crédito gravado.
 */
@Injectable()
export class CreditarCasoDeUso {
  constructor(private readonly movimentacao: MovimentacaoCarteira) {}

  async executar(entrada: EntradaCreditar): Promise<SaidaMovimento> {
    return this.movimentacao.movimentar(entrada, (carteira, daReferencia, contexto) =>
      carteira.creditar(
        { valor: entrada.valor, referencia: entrada.referencia, descricao: entrada.descricao },
        daReferencia,
        contexto,
      ),
    );
  }
}
