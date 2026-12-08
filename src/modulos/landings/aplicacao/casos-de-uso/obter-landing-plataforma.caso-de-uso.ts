import { Inject, Injectable } from '@nestjs/common';
import { LandingErros } from '../../dominio/landing.erros';
import type { PublicacaoLanding } from '../../dominio/publicacao-landing';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import {
  PUBLICACAO_LANDING_REPOSITORIO,
  type PublicacaoLandingRepositorio,
} from '../portas/publicacao-landing.repositorio';
import { type LandingVisao, MontadorLandings } from './landing-visao';

export interface LandingPlataformaDetalhe {
  landing: LandingVisao;
  publicacoes: PublicacaoLanding[];
}

/**
 * Uma landing de qualquer organização, com conteúdo, URL e publicações (spec 010, RF23).
 * Inexistente: `LANDING_NAO_ENCONTRADA`.
 */
@Injectable()
export class ObterLandingPlataformaCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(PUBLICACAO_LANDING_REPOSITORIO)
    private readonly publicacoes: PublicacaoLandingRepositorio,
    private readonly montador: MontadorLandings,
  ) {}

  async executar(entrada: { landingId: string }): Promise<LandingPlataformaDetalhe> {
    const landing = await this.landings.buscarPorId(entrada.landingId);
    if (landing === null) throw LandingErros.naoEncontrada();
    const [visao, publicacoes] = await Promise.all([
      this.montador.visao(landing),
      this.publicacoes.listarDaLanding(landing.id),
    ]);
    return { landing: visao, publicacoes };
  }
}
