import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { DadosLanding } from '../../dominio/dados-landing';
import type { Landing } from '../../dominio/landing.entidade';
import {
  IMAGEM_LANDING_REPOSITORIO,
  type ImagemLandingRepositorio,
} from '../portas/imagem-landing.repositorio';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import {
  ORGANIZACAO_SITUACAO,
  type OrganizacaoSituacaoPorta,
} from '../portas/organizacao-situacao.porta';
import { TOKEN_PREVIA, type TokenPreviaPorta } from '../portas/token-previa.porta';

/** Visão de leitura para o renderizador (nada além do que a página mostra). */
export interface LandingPublica {
  landingId: string;
  slug: string;
  dados: DadosLanding;
  /** Ids das imagens que existem na landing (o renderizador ignora id citado sem imagem). */
  imagemIds: ReadonlySet<string>;
  previa: boolean;
}

export interface EntradaResolverLandingPublica {
  slug: string;
  /** `?previa=<token>` da requisição, se houver. */
  tokenPrevia?: string;
}

/**
 * RF21, RF25, RF28, RF29: a landing é servida só se `PUBLICADA`, ainda não vencida e de
 * organização não bloqueada. Com token de prévia válido para o slug, o conteúdo atual de um
 * rascunho, publicada ou vencida (retirada nunca volta a ser servida). `null` = indisponível,
 * sem dizer o motivo.
 */
@Injectable()
export class ResolverLandingPublicaCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(IMAGEM_LANDING_REPOSITORIO) private readonly imagens: ImagemLandingRepositorio,
    @Inject(TOKEN_PREVIA) private readonly tokens: TokenPreviaPorta,
    @Inject(ORGANIZACAO_SITUACAO) private readonly situacao: OrganizacaoSituacaoPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaResolverLandingPublica): Promise<LandingPublica | null> {
    const landing = await this.landings.buscarPorSlug(entrada.slug);
    if (landing === null) return null;
    const previa = await this.previaValida(landing, entrada);
    if (!previa && !landing.estaNoAr(this.relogio.agora())) return null;
    if (await this.situacao.estaBloqueada(landing.organizacaoId)) return null;
    const imagens = await this.imagens.listarDaLanding(landing.id);
    return {
      landingId: landing.id,
      slug: entrada.slug,
      dados: landing.dados,
      imagemIds: new Set(imagens.map((imagem) => imagem.id)),
      previa,
    };
  }

  private async previaValida(
    landing: Landing,
    entrada: EntradaResolverLandingPublica,
  ): Promise<boolean> {
    if (entrada.tokenPrevia === undefined) return false;
    if (landing.status === 'RETIRADA' || landing.status === 'APAGADA') return false;
    return (await this.tokens.validar(entrada.tokenPrevia, entrada.slug)) === landing.id;
  }
}
