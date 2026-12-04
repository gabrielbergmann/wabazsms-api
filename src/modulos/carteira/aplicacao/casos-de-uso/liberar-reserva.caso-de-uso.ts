import { Injectable } from '@nestjs/common';
import {
  type EntradaMovimento,
  MovimentacaoCarteira,
  type SaidaMovimento,
} from './movimentacao-carteira';

export interface EntradaLiberarReserva extends EntradaMovimento {
  /** Ex.: "Valor liberado do pedido Silver". */
  descricao?: string;
}

const DESCRICAO_PADRAO = 'Valor reservado liberado';

/** RF07: devolve ao disponível a reserva aberta (idempotente, ADR-003). Exportado para a 006. */
@Injectable()
export class LiberarReservaCasoDeUso {
  constructor(private readonly movimentacao: MovimentacaoCarteira) {}

  async executar(entrada: EntradaLiberarReserva): Promise<SaidaMovimento> {
    return this.movimentacao.movimentar(entrada, (carteira, daReferencia, contexto) =>
      carteira.liberar(
        { referencia: entrada.referencia, descricao: entrada.descricao ?? DESCRICAO_PADRAO },
        daReferencia,
        contexto,
      ),
    );
  }
}
