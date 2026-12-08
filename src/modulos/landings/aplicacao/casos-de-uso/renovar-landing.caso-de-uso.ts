import { Inject, Injectable } from '@nestjs/common';
import { OPCOES_LANDINGS, type OpcoesLandings } from '../opcoes-landings';
import {
  type EntradaPublicacaoPaga,
  PublicacaoPaga,
  type ResultadoPublicacao,
} from './publicacao-paga';

/**
 * RF18, RF19: renova `PUBLICADA` ou `VENCIDA` há no máximo `LANDING_RENOVACAO_JANELA_DIAS`,
 * cobrando o prazo escolhido.
 */
@Injectable()
export class RenovarLandingCasoDeUso {
  constructor(
    private readonly publicacaoPaga: PublicacaoPaga,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
  ) {}

  executar(entrada: EntradaPublicacaoPaga): Promise<ResultadoPublicacao> {
    return this.publicacaoPaga.executar('RENOVACAO', entrada, (landing, prazo, agora) =>
      landing.renovar(prazo, agora, this.opcoes.renovacaoJanelaDias),
    );
  }
}
