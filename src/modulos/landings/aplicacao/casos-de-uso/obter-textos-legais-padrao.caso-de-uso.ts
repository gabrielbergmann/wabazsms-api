import { Inject, Injectable } from '@nestjs/common';
import { type TextosLegais, textosLegaisPadrao } from '../../dominio/textos-legais';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { landingDaOrganizacao } from './landing-visao';

/** RF07: textos padrão com o nome da empresa (ou da landing), sem gravar nada. */
@Injectable()
export class ObterTextosLegaisPadraoCasoDeUso {
  constructor(@Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio) {}

  async executar(entrada: { organizacaoId: string; landingId: string }): Promise<TextosLegais> {
    const landing = landingDaOrganizacao(
      await this.landings.buscarPorId(entrada.landingId),
      entrada.organizacaoId,
    );
    const props = landing.paraProps();
    return textosLegaisPadrao(props.dados.empresa.nomeEmpresa ?? props.nome);
  }
}
