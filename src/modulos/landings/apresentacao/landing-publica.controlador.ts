import { Injectable } from '@nestjs/common';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { ObterConteudoImagemCasoDeUso } from '../aplicacao/casos-de-uso/obter-conteudo-imagem.caso-de-uso';
import {
  type LandingPublica,
  ResolverLandingPublicaCasoDeUso,
} from '../aplicacao/casos-de-uso/resolver-landing-publica.caso-de-uso';
import {
  PAGINA_INDISPONIVEL,
  RenderizadorLanding,
} from '../infraestrutura/renderizacao/renderizador-landing';

/** Requisição no host de uma landing, já sem porta e com o slug extraído. */
export interface RequisicaoLanding {
  slug: string;
  /** Caminho sem a consulta. */
  caminho: string;
  tokenPrevia?: string;
}

export type TipoRespostaLanding = 'PAGINA' | 'ESTILO' | 'IMAGEM' | 'INDISPONIVEL';

export interface RespostaLanding {
  status: number;
  tipo: TipoRespostaLanding;
  tipoConteudo: string;
  corpo: string | Buffer;
  /** A resposta veio de um token de prévia válido (RF29: sem cache, `noindex`). */
  previa: boolean;
}

const HTML = 'text/html; charset=utf-8';
const IMAGEM = /^\/imagens\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/;

export const RESPOSTA_INDISPONIVEL: RespostaLanding = {
  status: 404,
  tipo: 'INDISPONIVEL',
  tipoConteudo: HTML,
  corpo: PAGINA_INDISPONIVEL,
  previa: false,
};

/**
 * RF25 a RF29: o que o host `<slug>.<LANDING_DOMINIO_BASE>` serve. Chamado pelo
 * `LandingHostMiddleware` (fora das rotas `/v1`); qualquer caminho, landing ou imagem
 * indisponível vira a mesma página genérica 404, sem dizer o motivo.
 */
@Injectable()
export class LandingPublicaControlador {
  constructor(
    private readonly resolver: ResolverLandingPublicaCasoDeUso,
    private readonly conteudoImagem: ObterConteudoImagemCasoDeUso,
  ) {}

  async atender(requisicao: RequisicaoLanding): Promise<RespostaLanding> {
    const imagemId = IMAGEM.exec(requisicao.caminho)?.[1];
    const conhecido = ['/', '/privacidade', '/termos', '/estilo.css'].includes(requisicao.caminho);
    if (!conhecido && imagemId === undefined) return RESPOSTA_INDISPONIVEL;
    const landing = await this.resolver.executar({
      slug: requisicao.slug,
      ...(requisicao.tokenPrevia === undefined ? {} : { tokenPrevia: requisicao.tokenPrevia }),
    });
    if (landing === null) return RESPOSTA_INDISPONIVEL;
    const token = landing.previa ? requisicao.tokenPrevia : undefined;
    const pagina = (corpo: string): RespostaLanding => ({
      status: 200,
      tipo: 'PAGINA',
      tipoConteudo: HTML,
      corpo,
      previa: landing.previa,
    });
    switch (requisicao.caminho) {
      case '/':
        return pagina(RenderizadorLanding.pagina(landing, token));
      case '/privacidade':
        return pagina(RenderizadorLanding.privacidade(landing, token));
      case '/termos':
        return pagina(RenderizadorLanding.termos(landing, token));
      case '/estilo.css':
        return {
          status: 200,
          tipo: 'ESTILO',
          tipoConteudo: 'text/css; charset=utf-8',
          corpo: RenderizadorLanding.estilo(landing),
          previa: landing.previa,
        };
      default:
        return this.imagem(landing, imagemId ?? '');
    }
  }

  private async imagem(landing: LandingPublica, imagemId: string): Promise<RespostaLanding> {
    if (!landing.imagemIds.has(imagemId)) return RESPOSTA_INDISPONIVEL;
    try {
      const corpo = await this.conteudoImagem.executar({ landingId: landing.landingId, imagemId });
      return {
        status: 200,
        tipo: 'IMAGEM',
        tipoConteudo: 'image/webp',
        corpo,
        previa: landing.previa,
      };
    } catch (erro) {
      if (erro instanceof ErroDominio && erro.tipo === 'NAO_ENCONTRADO') {
        return RESPOSTA_INDISPONIVEL;
      }
      throw erro;
    }
  }
}
