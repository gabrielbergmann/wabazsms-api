import { Injectable } from '@nestjs/common';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { RECARGA_MAXIMA, RECARGA_MINIMA } from '../../../../compartilhado/dominio/limites-recarga';
import {
  ConsultarAceiteTermosCasoDeUso,
  type SituacaoTermos,
} from './consultar-aceite-termos.caso-de-uso';
import { ConsultarSaldoCasoDeUso } from './consultar-saldo.caso-de-uso';

export interface ResumoCarteira {
  saldoDisponivel: Dinheiro;
  saldoReservado: Dinheiro;
  termos: SituacaoTermos;
  recarga: { minima: Dinheiro; maxima: Dinheiro };
}

/** `GET /v1/carteira` (RF13): saldos, situação dos Termos e limites da recarga. */
@Injectable()
export class ObterCarteiraCasoDeUso {
  constructor(
    private readonly consultarSaldo: ConsultarSaldoCasoDeUso,
    private readonly consultarTermos: ConsultarAceiteTermosCasoDeUso,
  ) {}

  async executar(entrada: { organizacaoId: string; usuarioId: string }): Promise<ResumoCarteira> {
    const [saldo, termos] = await Promise.all([
      this.consultarSaldo.executar({ organizacaoId: entrada.organizacaoId }),
      this.consultarTermos.executar({ usuarioId: entrada.usuarioId }),
    ]);
    return { ...saldo, termos, recarga: { minima: RECARGA_MINIMA, maxima: RECARGA_MAXIMA } };
  }
}
