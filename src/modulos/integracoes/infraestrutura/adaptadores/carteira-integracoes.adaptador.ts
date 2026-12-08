import { Injectable } from '@nestjs/common';
import { ConsultarSaldoCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/consultar-saldo.caso-de-uso';
import type { SaldoPublico } from '../../aplicacao/contratos-publicos';
import type { CarteiraIntegracoesPorta } from '../../aplicacao/portas/carteira-integracoes.porta';

/** Saldo pela 004, com os mesmos campos da rota do app (`centavosComoNumero`). */
@Injectable()
export class CarteiraIntegracoesAdaptador implements CarteiraIntegracoesPorta {
  constructor(private readonly consultarSaldo: ConsultarSaldoCasoDeUso) {}

  async saldo(organizacaoId: string): Promise<SaldoPublico> {
    const saldo = await this.consultarSaldo.executar({ organizacaoId });
    return {
      saldoDisponivelCentavos: saldo.saldoDisponivel.centavosComoNumero(),
      saldoReservadoCentavos: saldo.saldoReservado.centavosComoNumero(),
    };
  }
}
