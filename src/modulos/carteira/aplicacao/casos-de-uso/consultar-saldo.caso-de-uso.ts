import { Inject, Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { CARTEIRA_REPOSITORIO, type CarteiraRepositorio } from '../portas/carteira.repositorio';

export interface SaldoCarteira {
  saldoDisponivel: Dinheiro;
  saldoReservado: Dinheiro;
}

/** Saldo atual, leitura sem bloqueio; zero sem carteira (ADR-002). Exportado para 006, 009 e 010. */
@Injectable()
export class ConsultarSaldoCasoDeUso {
  constructor(@Inject(CARTEIRA_REPOSITORIO) private readonly carteiras: CarteiraRepositorio) {}

  async executar(entrada: { organizacaoId: string }): Promise<SaldoCarteira> {
    const carteira = await this.carteiras.obter(entrada.organizacaoId);
    return {
      saldoDisponivel: carteira?.saldoDisponivel ?? Dinheiro.zero(),
      saldoReservado: carteira?.saldoReservado ?? Dinheiro.zero(),
    };
  }
}
