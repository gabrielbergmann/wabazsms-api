import { Inject, Injectable } from '@nestjs/common';
import { OPCOES_CARTEIRA, type OpcoesCarteira } from '../opcoes-carteira';
import {
  TERMOS_ACEITE_REPOSITORIO,
  type TermosAceiteRepositorio,
} from '../portas/termos-aceite.repositorio';

export interface SituacaoTermos {
  versaoAtual: string;
  url: string;
  aceitos: boolean;
}

/** Se o usuário aceitou a versão atual dos Termos (RF13, RF18). Exportado para `pagamentos`. */
@Injectable()
export class ConsultarAceiteTermosCasoDeUso {
  constructor(
    @Inject(TERMOS_ACEITE_REPOSITORIO) private readonly termos: TermosAceiteRepositorio,
    @Inject(OPCOES_CARTEIRA) private readonly opcoes: OpcoesCarteira,
  ) {}

  async executar(entrada: { usuarioId: string }): Promise<SituacaoTermos> {
    const versaoAtual = this.opcoes.termosVersaoAtual;
    return {
      versaoAtual,
      url: this.opcoes.termosUrl,
      aceitos: await this.termos.aceitou(entrada.usuarioId, versaoAtual),
    };
  }
}
