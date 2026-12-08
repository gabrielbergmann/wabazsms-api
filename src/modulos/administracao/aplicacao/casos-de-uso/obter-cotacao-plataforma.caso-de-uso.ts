import { Inject, Injectable } from '@nestjs/common';
import {
  type CotacaoPlataforma,
  PROVEDORES_PLATAFORMA,
  type ProvedoresPlataformaPorta,
} from '../portas/provedores-plataforma.porta';

/** Cotação do dólar vigente, marcada como desatualizada depois do prazo da 005 (RF14). */
@Injectable()
export class ObterCotacaoPlataformaCasoDeUso {
  constructor(
    @Inject(PROVEDORES_PLATAFORMA) private readonly provedores: ProvedoresPlataformaPorta,
  ) {}

  executar(): Promise<CotacaoPlataforma> {
    return this.provedores.cotacaoVigente();
  }
}
