import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { StatusLanding } from '../../dominio/landing.entidade';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { MontadorLandings } from './landing-visao';
import type { PaginaLandingsVisao } from './listar-landings.caso-de-uso';
export interface EntradaListarLandingsPlataforma {
  organizacaoId?: string;
  status?: StatusLanding;
  slug?: string;
  pagina: number;
  tamanho: number;
}

/** Landings de todas as organizações para a plataforma (spec 010, RF23). */
@Injectable()
export class ListarLandingsPlataformaCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly montador: MontadorLandings,
  ) {}

  async executar(entrada: EntradaListarLandingsPlataforma): Promise<PaginaLandingsVisao> {
    const pagina = await this.landings.listar({
      ...(entrada.organizacaoId === undefined ? {} : { organizacaoId: entrada.organizacaoId }),
      ...(entrada.status === undefined ? {} : { status: entrada.status }),
      ...(entrada.slug === undefined ? {} : { slug: entrada.slug }),
      agora: this.relogio.agora(),
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
    });
    return {
      itens: await this.montador.visoes(pagina.itens),
      total: pagina.total,
      pagina: entrada.pagina,
      tamanho: entrada.tamanho,
    };
  }
}
