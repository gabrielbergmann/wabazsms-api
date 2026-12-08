import { Inject, Injectable } from '@nestjs/common';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { landingDaOrganizacao, type LandingVisao, MontadorLandings } from './landing-visao';

/** Detalhe de uma landing da organização ativa. */
@Injectable()
export class ObterLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    private readonly montador: MontadorLandings,
  ) {}

  async executar(entrada: { organizacaoId: string; landingId: string }): Promise<LandingVisao> {
    const landing = landingDaOrganizacao(
      await this.landings.buscarPorId(entrada.landingId),
      entrada.organizacaoId,
    );
    return this.montador.visao(landing);
  }
}
