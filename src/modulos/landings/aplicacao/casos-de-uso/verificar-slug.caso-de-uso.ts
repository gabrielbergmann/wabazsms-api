import { Inject, Injectable } from '@nestjs/common';
import { type MotivoSlugIndisponivel, SlugLanding } from '../../dominio/slug-landing.valor';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';

export interface DisponibilidadeSlug {
  disponivel: boolean;
  motivo: MotivoSlugIndisponivel | null;
}

/** RF04: o slug segue o padrão, não é reservado e não está em uso. */
@Injectable()
export class VerificarSlugCasoDeUso {
  constructor(@Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio) {}

  async executar(slug: string): Promise<DisponibilidadeSlug> {
    const recusa = SlugLanding.motivoRecusa(slug);
    if (recusa !== null) return { disponivel: false, motivo: recusa };
    if (await this.landings.slugEmUso(slug)) return { disponivel: false, motivo: 'EM_USO' };
    return { disponivel: true, motivo: null };
  }
}
