import { Inject, Injectable } from '@nestjs/common';
import type { SaldoPublico } from '../contratos-publicos';
import {
  CARTEIRA_INTEGRACOES,
  type CarteiraIntegracoesPorta,
} from '../portas/carteira-integracoes.porta';

/** RF14: saldo disponível e reservado da organização da chave (mesmos campos da 004). */
@Injectable()
export class ConsultarSaldoPublicoCasoDeUso {
  constructor(@Inject(CARTEIRA_INTEGRACOES) private readonly carteira: CarteiraIntegracoesPorta) {}

  executar(entrada: { organizacaoId: string }): Promise<SaldoPublico> {
    return this.carteira.saldo(entrada.organizacaoId);
  }
}
