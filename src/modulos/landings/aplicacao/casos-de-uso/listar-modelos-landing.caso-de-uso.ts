import { Injectable } from '@nestjs/common';
import {
  CORES_SUGERIDAS,
  DESCRICAO_ESTILOS,
  DESCRICAO_MODELOS,
  type DescricaoEstilo,
  type DescricaoModelo,
} from '../../dominio/catalogo-visual';

export interface CatalogoVisual {
  modelos: readonly DescricaoModelo[];
  cores: readonly string[];
  estilos: readonly DescricaoEstilo[];
}

/** RF06: modelos, paleta sugerida e estilos do protótipo. */
@Injectable()
export class ListarModelosLandingCasoDeUso {
  executar(): CatalogoVisual {
    return { modelos: DESCRICAO_MODELOS, cores: CORES_SUGERIDAS, estilos: DESCRICAO_ESTILOS };
  }
}
