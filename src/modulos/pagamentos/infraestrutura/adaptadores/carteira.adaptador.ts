import { Injectable } from '@nestjs/common';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ConsultarAceiteTermosCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/consultar-aceite-termos.caso-de-uso';
import { CreditarCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/creditar.caso-de-uso';
import type { CarteiraPorta } from '../../aplicacao/portas/carteira.porta';

/** Descrição padrão do crédito de recarga no extrato (spec 004). */
export const DESCRICAO_CREDITO_RECARGA = 'Recarga Pix';

/** `CarteiraPorta` com os casos de uso exportados pela `carteira`. */
@Injectable()
export class CarteiraAdaptador implements CarteiraPorta {
  constructor(
    private readonly creditar: CreditarCasoDeUso,
    private readonly consultarTermos: ConsultarAceiteTermosCasoDeUso,
  ) {}

  async creditarRecarga(entrada: {
    organizacaoId: string;
    recargaId: string;
    valor: Dinheiro;
  }): Promise<{ saldoDisponivel: Dinheiro }> {
    const saida = await this.creditar.executar({
      organizacaoId: entrada.organizacaoId,
      referencia: { tipo: 'RECARGA', id: entrada.recargaId },
      autor: { tipo: 'SISTEMA', id: null },
      valor: entrada.valor,
      descricao: DESCRICAO_CREDITO_RECARGA,
    });
    return { saldoDisponivel: saida.saldoDisponivel };
  }

  async termosAceitos(usuarioId: string): Promise<boolean> {
    return (await this.consultarTermos.executar({ usuarioId })).aceitos;
  }
}
