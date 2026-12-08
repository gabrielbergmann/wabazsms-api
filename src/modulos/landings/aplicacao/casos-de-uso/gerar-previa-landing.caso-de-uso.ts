import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { LandingErros } from '../../dominio/landing.erros';
import { OPCOES_LANDINGS, type OpcoesLandings, urlLanding } from '../opcoes-landings';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { TOKEN_PREVIA, type TokenPreviaPorta } from '../portas/token-previa.porta';
import { landingDaOrganizacao } from './landing-visao';

export interface PreviaLanding {
  url: string;
  expiraEm: Date;
}

/**
 * RF12 (ADR-002): endereço da prévia no domínio das landings com token temporário. Landing
 * retirada ou apagada não tem prévia (o conteúdo retirado não volta a ser servido).
 */
@Injectable()
export class GerarPreviaLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(TOKEN_PREVIA) private readonly tokens: TokenPreviaPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
  ) {}

  async executar(entrada: { organizacaoId: string; landingId: string }): Promise<PreviaLanding> {
    const landing = landingDaOrganizacao(
      await this.landings.buscarPorId(entrada.landingId),
      entrada.organizacaoId,
    );
    landing.exigirEditavel();
    const slug = landing.slug;
    if (slug === null) throw LandingErros.edicaoNaoPermitida();
    const validade = this.opcoes.previaValidadeSegundos;
    const token = await this.tokens.gerar(landing.id, slug, validade);
    return {
      url: urlLanding(this.opcoes, slug, `/?previa=${encodeURIComponent(token)}`),
      expiraEm: new Date(this.relogio.agora().getTime() + validade * 1000),
    };
  }
}
