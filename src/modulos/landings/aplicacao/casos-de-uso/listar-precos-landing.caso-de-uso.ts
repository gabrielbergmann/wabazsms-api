import { Inject, Injectable } from '@nestjs/common';
import type { PrecoLanding } from '../../dominio/preco-landing';
import {
  PRECO_LANDING_REPOSITORIO,
  type PrecoLandingRepositorio,
} from '../portas/preco-landing.repositorio';

/** RF06: preços vigentes por prazo (prazo sem preço não aparece, RF17). */
@Injectable()
export class ListarPrecosLandingCasoDeUso {
  constructor(
    @Inject(PRECO_LANDING_REPOSITORIO) private readonly precos: PrecoLandingRepositorio,
  ) {}

  executar(): Promise<PrecoLanding[]> {
    return this.precos.listar();
  }
}
