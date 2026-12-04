import { Injectable } from '@nestjs/common';
import { AceitarConviteNoCadastroCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/aceitar-convite-no-cadastro.caso-de-uso';
import { AceitarConviteCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/aceitar-convite.caso-de-uso';
import { ValidarConviteParaCadastroCasoDeUso } from '../../../organizacoes/aplicacao/casos-de-uso/validar-convite-para-cadastro.caso-de-uso';
import type { AceiteConvite, ConvitesPorta } from '../../aplicacao/portas/convites.porta';

/** Ponte para os convites do módulo organizacoes (spec 003, ADR-003). */
@Injectable()
export class ConvitesAdaptador implements ConvitesPorta {
  constructor(
    private readonly validar: ValidarConviteParaCadastroCasoDeUso,
    private readonly aceitarCadastro: AceitarConviteNoCadastroCasoDeUso,
    private readonly aceitarComConta: AceitarConviteCasoDeUso,
  ) {}

  validarParaCadastro(token: string, email: string): Promise<{ organizacaoId: string }> {
    return this.validar.executar({ token, email });
  }

  aceitarNoCadastro(aceite: AceiteConvite): Promise<{ organizacaoId: string }> {
    return this.aceitarCadastro.executar(aceite);
  }

  aceitar(aceite: Omit<AceiteConvite, 'email'>): Promise<{ organizacaoId: string }> {
    return this.aceitarComConta.executar(aceite);
  }
}
