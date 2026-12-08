import { Inject, Injectable } from '@nestjs/common';
import {
  LANDINGS_PLATAFORMA,
  type LandingsPlataformaPorta,
  type PrecoLandingPlataforma,
} from '../portas/landings-plataforma.porta';

/** Preço de cada prazo da landing com data e autor (RF10); prazo sem preço não aparece. */
@Injectable()
export class ListarPrecosLandingPlataformaCasoDeUso {
  constructor(@Inject(LANDINGS_PLATAFORMA) private readonly landings: LandingsPlataformaPorta) {}

  executar(): Promise<PrecoLandingPlataforma[]> {
    return this.landings.precos();
  }
}
