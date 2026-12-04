import { Injectable } from '@nestjs/common';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import {
  type EntradaMovimento,
  MovimentacaoCarteira,
  type SaidaMovimento,
} from './movimentacao-carteira';

export interface EntradaCobrarDireto extends EntradaMovimento {
  valor: Dinheiro;
  descricao: string;
}

/** RF09 (ADR-004): RESERVA + CAPTURA na mesma transação. Exportado para a 008 (landings). */
@Injectable()
export class CobrarDiretoCasoDeUso {
  constructor(private readonly movimentacao: MovimentacaoCarteira) {}

  async executar(entrada: EntradaCobrarDireto): Promise<SaidaMovimento> {
    return this.movimentacao.movimentar(entrada, (carteira, daReferencia, contexto) =>
      carteira.cobrarDireto(
        { valor: entrada.valor, referencia: entrada.referencia, descricao: entrada.descricao },
        daReferencia,
        contexto,
      ),
    );
  }
}
