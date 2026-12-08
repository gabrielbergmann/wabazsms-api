import { Inject, Injectable } from '@nestjs/common';
import type { PublicacaoLanding } from '../../dominio/publicacao-landing';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import {
  PUBLICACAO_LANDING_REPOSITORIO,
  type PublicacaoLandingRepositorio,
} from '../portas/publicacao-landing.repositorio';
import { landingDaOrganizacao } from './landing-visao';

/** Histórico das publicações e renovações pagas, mais recentes primeiro. */
@Injectable()
export class ListarPublicacoesCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(PUBLICACAO_LANDING_REPOSITORIO)
    private readonly publicacoes: PublicacaoLandingRepositorio,
  ) {}

  async executar(entrada: {
    organizacaoId: string;
    landingId: string;
  }): Promise<PublicacaoLanding[]> {
    const landing = landingDaOrganizacao(
      await this.landings.buscarPorId(entrada.landingId),
      entrada.organizacaoId,
    );
    return this.publicacoes.listarDaLanding(landing.id);
  }
}
