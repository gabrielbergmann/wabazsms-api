import { Injectable } from '@nestjs/common';
import {
  type EntradaMovimento,
  MovimentacaoCarteira,
  type SaidaMovimento,
} from './movimentacao-carteira';

export interface EntradaCapturarReserva extends EntradaMovimento {
  /** Ex.: "Pedido Silver concluído". */
  descricao?: string;
}

const DESCRICAO_PADRAO = 'Valor reservado cobrado';

/** RF06: captura o valor integral da reserva aberta (idempotente, ADR-003). Exportado para a 006. */
@Injectable()
export class CapturarReservaCasoDeUso {
  constructor(private readonly movimentacao: MovimentacaoCarteira) {}

  async executar(entrada: EntradaCapturarReserva): Promise<SaidaMovimento> {
    return this.movimentacao.movimentar(entrada, (carteira, daReferencia, contexto) =>
      carteira.capturar(
        { referencia: entrada.referencia, descricao: entrada.descricao ?? DESCRICAO_PADRAO },
        daReferencia,
        contexto,
      ),
    );
  }
}
