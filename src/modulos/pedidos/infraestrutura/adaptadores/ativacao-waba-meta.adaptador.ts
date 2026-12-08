import { Injectable } from '@nestjs/common';
import { PrepararAtivacaoWabaCasoDeUso } from '../../../meta/aplicacao/casos-de-uso/preparar-ativacao-waba.caso-de-uso';
import type {
  AtivacaoWabaPorta,
  PreparacaoAtivacaoWaba,
} from '../../aplicacao/portas/ativacao-waba.porta';

/**
 * Ativação na WABA pela spec 007 (ADR-007 da 006): valida e grava a ativação na transação de
 * criação do pedido. Recusa (WABA indisponível, integração desativada) desfaz o pedido.
 */
@Injectable()
export class AtivacaoWabaMetaAdaptador implements AtivacaoWabaPorta {
  constructor(private readonly prepararAtivacao: PrepararAtivacaoWabaCasoDeUso) {}

  async preparar(entrada: PreparacaoAtivacaoWaba): Promise<void> {
    await this.prepararAtivacao.executar(entrada);
  }
}
