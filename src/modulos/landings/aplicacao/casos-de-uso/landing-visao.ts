import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { CampoInvalido } from '../../../../compartilhado/dominio/erro-dominio';
import type { ImagemLanding } from '../../dominio/imagem-landing';
import type { Landing, PropsLanding, StatusLanding } from '../../dominio/landing.entidade';
import { LandingErros } from '../../dominio/landing.erros';
import { OPCOES_LANDINGS, type OpcoesLandings, urlLanding } from '../opcoes-landings';
import {
  IMAGEM_LANDING_REPOSITORIO,
  type ImagemLandingRepositorio,
} from '../portas/imagem-landing.repositorio';

/** Landing como o app vê (`LandingResposta`). */
export interface LandingVisao {
  dados: PropsLanding;
  /** Status efetivo: `PUBLICADA` já vencida aparece como `VENCIDA` (RF21). */
  status: StatusLanding;
  slugEditavel: boolean;
  /** Fim da janela de renovação, só quando vencida (RF18). */
  renovavelAte: Date | null;
  /** Endereço público; `null` quando apagada (sem slug). */
  url: string | null;
  pendencias: CampoInvalido[];
  imagens: ImagemLanding[];
}

/** A landing pertence à organização ativa; senão, 404 (não revela que existe em outra). */
export function landingDaOrganizacao(landing: Landing | null, organizacaoId: string): Landing {
  if (landing?.organizacaoId !== organizacaoId) throw LandingErros.naoEncontrada();
  return landing;
}

@Injectable()
export class MontadorLandings {
  constructor(
    @Inject(IMAGEM_LANDING_REPOSITORIO) private readonly imagens: ImagemLandingRepositorio,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async visao(landing: Landing): Promise<LandingVisao> {
    const [visao] = await this.visoes([landing]);
    if (visao === undefined) throw LandingErros.naoEncontrada();
    return visao;
  }

  async visoes(landings: readonly Landing[]): Promise<LandingVisao[]> {
    if (landings.length === 0) return [];
    const imagens = await this.imagens.listarDasLandings(landings.map((landing) => landing.id));
    const agora = this.relogio.agora();
    return landings.map((landing) => {
      const slug = landing.slug;
      return {
        dados: landing.paraProps(),
        status: landing.statusEfetivo(agora),
        slugEditavel: landing.slugEditavel(),
        renovavelAte: landing.renovavelAte(agora, this.opcoes.renovacaoJanelaDias),
        url: slug === null ? null : urlLanding(this.opcoes, slug),
        pendencias: landing.status === 'APAGADA' ? [] : landing.pendencias(),
        imagens: imagens.filter((imagem) => imagem.landingId === landing.id),
      };
    });
  }
}
