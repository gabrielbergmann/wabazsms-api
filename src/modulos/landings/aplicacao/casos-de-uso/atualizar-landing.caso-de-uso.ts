import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { SecoesLanding } from '../../dominio/dados-landing';
import { LandingErros } from '../../dominio/landing.erros';
import { SlugLanding } from '../../dominio/slug-landing.valor';
import {
  IMAGEM_LANDING_REPOSITORIO,
  type ImagemLandingRepositorio,
} from '../portas/imagem-landing.repositorio';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { landingDaOrganizacao, type LandingVisao, MontadorLandings } from './landing-visao';

export interface EntradaAtualizarLanding {
  organizacaoId: string;
  landingId: string;
  nome?: string;
  slug?: string;
  dados?: SecoesLanding;
}

/** RF03 a RF05, RF08: troca nome, slug (antes da primeira publicação) e seções enviadas. */
@Injectable()
export class AtualizarLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(IMAGEM_LANDING_REPOSITORIO) private readonly imagens: ImagemLandingRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly montador: MontadorLandings,
  ) {}

  async executar(entrada: EntradaAtualizarLanding): Promise<LandingVisao> {
    const landing = await this.transacao.emTransacao(async () => {
      const atual = landingDaOrganizacao(
        await this.landings.bloquearPorId(entrada.landingId),
        entrada.organizacaoId,
      );
      const agora = this.relogio.agora();
      atual.exigirEditavel();
      if (entrada.nome !== undefined) atual.renomear(entrada.nome, agora);
      if (entrada.slug !== undefined && entrada.slug !== atual.slug) {
        const slug = SlugLanding.criar(entrada.slug);
        if (!atual.slugEditavel()) throw LandingErros.slugNaoEditavel();
        if (await this.landings.slugEmUso(slug.valor)) throw LandingErros.slugIndisponivel();
        atual.trocarSlug(slug, agora);
      }
      if (entrada.dados !== undefined) {
        const imagens = await this.imagens.listarDaLanding(atual.id);
        atual.atualizarDados(
          entrada.dados,
          imagens.map((imagem) => imagem.id),
          agora,
        );
      }
      await this.landings.salvar(atual);
      return atual;
    });
    return this.montador.visao(landing);
  }
}
