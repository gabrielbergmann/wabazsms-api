import { Inject, Injectable } from '@nestjs/common';
import { motivoValidado } from '../../dominio/motivo';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import type { AtorPlataforma } from '../ator-plataforma';
import {
  LANDINGS_PLATAFORMA,
  type LandingPlataformaDetalhe,
  type LandingsPlataformaPorta,
} from '../portas/landings-plataforma.porta';
import { ObterLandingPlataformaCasoDeUso } from './obter-landing-plataforma.caso-de-uso';

/**
 * RF23: retira a landing do ar com motivo pela 008 (sem reembolso; a 008 audita
 * `landing.retirada`) e devolve o detalhe.
 */
@Injectable()
export class RetirarLandingPlataformaCasoDeUso {
  constructor(
    @Inject(LANDINGS_PLATAFORMA) private readonly landings: LandingsPlataformaPorta,
    private readonly obter: ObterLandingPlataformaCasoDeUso,
  ) {}

  async executar(entrada: {
    landingId: string;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<LandingPlataformaDetalhe> {
    const existe = await this.landings.retirar({
      landingId: entrada.landingId,
      motivo: motivoValidado(entrada.motivo),
      ator: entrada.ator,
    });
    if (!existe) throw PlataformaErros.landingNaoEncontrada();
    return this.obter.executar({ landingId: entrada.landingId });
  }
}
