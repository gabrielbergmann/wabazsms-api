import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { StatusLanding } from '../../dominio/landing.entidade';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { type LandingVisao, MontadorLandings } from './landing-visao';

export interface EntradaListarLandings {
  organizacaoId: string;
  status?: StatusLanding;
  pagina: number;
  tamanho: number;
}

export interface PaginaLandingsVisao {
  itens: LandingVisao[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** Landings da organização ativa, paginadas, filtradas pelo status efetivo. */
@Injectable()
export class ListarLandingsCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly montador: MontadorLandings,
  ) {}

  async executar(entrada: EntradaListarLandings): Promise<PaginaLandingsVisao> {
    const pagina = await this.landings.listar({
      organizacaoId: entrada.organizacaoId,
      ...(entrada.status === undefined ? {} : { status: entrada.status }),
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
