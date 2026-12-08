import { Inject, Injectable } from '@nestjs/common';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';

/** Landings não apagadas da organização (contagem do detalhe da plataforma, spec 010, RF15). */
@Injectable()
export class ContarLandingsDaOrganizacaoCasoDeUso {
  constructor(@Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio) {}

  executar(organizacaoId: string): Promise<number> {
    return this.landings.contarNaoApagadas(organizacaoId);
  }
}
