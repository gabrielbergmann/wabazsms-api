import { Inject, Injectable } from '@nestjs/common';
import type { Pagina } from '../contratos-plataforma';
import {
  type FiltroLandingsPlataforma,
  LANDINGS_PLATAFORMA,
  type LandingPlataforma,
  type LandingsPlataformaPorta,
} from '../portas/landings-plataforma.porta';

/** Landings de todas as organizações com filtros de organização, status e slug (RF23). */
@Injectable()
export class ListarLandingsPlataformaCasoDeUso {
  constructor(@Inject(LANDINGS_PLATAFORMA) private readonly landings: LandingsPlataformaPorta) {}

  executar(filtro: FiltroLandingsPlataforma): Promise<Pagina<LandingPlataforma>> {
    return this.landings.listar(filtro);
  }
}
