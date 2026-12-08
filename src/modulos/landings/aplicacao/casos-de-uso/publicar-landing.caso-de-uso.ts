import { Injectable } from '@nestjs/common';
import { LandingErros } from '../../dominio/landing.erros';
import {
  type EntradaPublicacaoPaga,
  PublicacaoPaga,
  type ResultadoPublicacao,
} from './publicacao-paga';

export interface EntradaPublicarLanding extends EntradaPublicacaoPaga {
  /** Aviso de que a landing não garante aprovação pela Meta (RF-LP-08). */
  cienteSemGarantia: boolean;
}

/** RF13 a RF17: publica um `RASCUNHO` completo cobrando o preço vigente do prazo. */
@Injectable()
export class PublicarLandingCasoDeUso {
  constructor(private readonly publicacaoPaga: PublicacaoPaga) {}

  executar(entrada: EntradaPublicarLanding): Promise<ResultadoPublicacao> {
    if (!entrada.cienteSemGarantia) throw LandingErros.avisoNaoConfirmado();
    return this.publicacaoPaga.executar('PUBLICACAO', entrada, (landing, prazo, agora) =>
      landing.publicar(prazo, agora),
    );
  }
}
