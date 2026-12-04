import { Injectable } from '@nestjs/common';
import { AceitacaoConvite, type DadosAceite } from './aceitacao-convite';

/**
 * Aceite no cadastro da identidade (RF23, fluxo 6; exportado). Participa da transação do
 * cadastro: se o aceite falhar, a conta não é criada.
 */
@Injectable()
export class AceitarConviteNoCadastroCasoDeUso {
  constructor(private readonly aceitacao: AceitacaoConvite) {}

  executar(entrada: DadosAceite): Promise<{ organizacaoId: string }> {
    return this.aceitacao.aceitar(entrada);
  }
}
