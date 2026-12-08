import { Injectable } from '@nestjs/common';
import { CobrarDiretoCasoDeUso } from '../../../carteira/aplicacao/casos-de-uso/cobrar-direto.caso-de-uso';
import type {
  CarteiraLandingsPorta,
  CobrancaLanding,
} from '../../aplicacao/portas/carteira-landings.porta';

/** Cobrança direta da 004 com a referência `{ LANDING_PUBLICACAO, publicacaoId }` (ADR-006). */
@Injectable()
export class CarteiraLandingsAdaptador implements CarteiraLandingsPorta {
  constructor(private readonly cobrarDireto: CobrarDiretoCasoDeUso) {}

  async cobrar(cobranca: CobrancaLanding): Promise<void> {
    await this.cobrarDireto.executar({
      organizacaoId: cobranca.organizacaoId,
      referencia: { tipo: 'LANDING_PUBLICACAO', id: cobranca.publicacaoId },
      autor: { tipo: 'USUARIO', id: cobranca.usuarioId },
      valor: cobranca.valor,
      descricao: cobranca.descricao,
    });
  }
}
