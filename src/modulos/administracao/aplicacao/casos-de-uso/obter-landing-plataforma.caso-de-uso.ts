import { Inject, Injectable } from '@nestjs/common';
import { PlataformaErros } from '../../dominio/plataforma.erros';
import {
  LANDINGS_PLATAFORMA,
  type LandingPlataformaDetalhe,
  type LandingsPlataformaPorta,
} from '../portas/landings-plataforma.porta';

/** Uma landing com conteúdo, URL e publicações (RF23); inexistente: 404 da plataforma. */
@Injectable()
export class ObterLandingPlataformaCasoDeUso {
  constructor(@Inject(LANDINGS_PLATAFORMA) private readonly landings: LandingsPlataformaPorta) {}

  async executar(entrada: { landingId: string }): Promise<LandingPlataformaDetalhe> {
    const detalhe = await this.landings.obter(entrada.landingId);
    if (detalhe === null) throw PlataformaErros.landingNaoEncontrada();
    return detalhe;
  }
}
