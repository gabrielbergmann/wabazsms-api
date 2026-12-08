import { Inject, Injectable } from '@nestjs/common';
import type { Lancamento } from '../../dominio/lancamento.entidade';
import type { ReferenciaLancamento } from '../../dominio/referencia-lancamento';
import {
  LANCAMENTO_REPOSITORIO,
  type LancamentoRepositorio,
} from '../portas/lancamento.repositorio';

/**
 * Lançamentos de uma referência da organização, em ordem (ex.: reserva, captura e estornos de
 * um pedido no detalhe da plataforma, spec 010, RF21).
 */
@Injectable()
export class ListarLancamentosDaReferenciaCasoDeUso {
  constructor(
    @Inject(LANCAMENTO_REPOSITORIO) private readonly lancamentos: LancamentoRepositorio,
  ) {}

  async executar(entrada: {
    organizacaoId: string;
    referencia: ReferenciaLancamento;
  }): Promise<Lancamento[]> {
    const lancamentos = await this.lancamentos.daReferencia(entrada.referencia);
    return lancamentos.filter(
      (lancamento) => lancamento.paraProps().organizacaoId === entrada.organizacaoId,
    );
  }
}
