import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import type { LandingVisao } from '../aplicacao/casos-de-uso/landing-visao';
import type { PaginaLandingsVisao } from '../aplicacao/casos-de-uso/listar-landings.caso-de-uso';
import type { ResultadoPublicacao } from '../aplicacao/casos-de-uso/publicacao-paga';
import type { ImagemLanding } from '../dominio/imagem-landing';
import { LandingErros } from '../dominio/landing.erros';
import type { PrecoLanding } from '../dominio/preco-landing';
import type { PublicacaoLanding } from '../dominio/publicacao-landing';
import type {
  ImagemLandingResposta,
  LandingResposta,
  PaginaLandingsResposta,
  PrecosLandingResposta,
  PublicacaoLandingResposta,
  ResultadoPublicacaoResposta,
} from './landings.esquemas';

/** Organização ativa da sessão (a guarda de permissão já conferiu o vínculo). */
export function organizacaoAtiva(usuario: UsuarioAutenticado): string {
  if (usuario.organizacaoId === null) throw LandingErros.semOrganizacaoAtiva();
  return usuario.organizacaoId;
}

const iso = (data: Date | null): string | null => data?.toISOString() ?? null;

export function paraImagemResposta(imagem: ImagemLanding): ImagemLandingResposta {
  return {
    id: imagem.id,
    uso: imagem.uso,
    largura: imagem.largura,
    altura: imagem.altura,
    tamanhoBytes: imagem.tamanhoBytes,
    criadoEm: imagem.criadoEm.toISOString(),
  };
}

export function paraLandingResposta(visao: LandingVisao): LandingResposta {
  const props = visao.dados;
  return {
    id: props.id,
    nome: props.nome,
    slug: props.slug,
    url: visao.url,
    status: visao.status,
    slugEditavel: visao.slugEditavel,
    venceEm: iso(props.venceEm),
    vencidaEm: iso(props.vencidaEm),
    renovavelAte: iso(visao.renovavelAte),
    publicadaPrimeiraVezEm: iso(props.publicadaPrimeiraVezEm),
    pendencias: visao.pendencias,
    // Conteúdo gravado já passou pelo esquema estrito; a UF é texto no domínio.
    dados: props.dados as LandingResposta['dados'],
    imagens: visao.imagens.map(paraImagemResposta),
    criadoEm: props.criadoEm.toISOString(),
    atualizadoEm: props.atualizadoEm.toISOString(),
  };
}

export function paraPaginaLandings(pagina: PaginaLandingsVisao): PaginaLandingsResposta {
  return { ...pagina, itens: pagina.itens.map(paraLandingResposta) };
}

export function paraPublicacaoResposta(publicacao: PublicacaoLanding): PublicacaoLandingResposta {
  return {
    id: publicacao.id,
    tipo: publicacao.tipo,
    prazoHoras: publicacao.prazoHoras,
    precoCentavos: publicacao.preco.centavosComoNumero(),
    venceEmAntes: iso(publicacao.venceEmAntes),
    venceEmDepois: publicacao.venceEmDepois.toISOString(),
    cienteSemGarantiaEm: iso(publicacao.cienteSemGarantiaEm),
    criadoPorUsuarioId: publicacao.criadoPorUsuarioId,
    criadoEm: publicacao.criadoEm.toISOString(),
  };
}

export function paraResultadoPublicacao(
  resultado: ResultadoPublicacao,
): ResultadoPublicacaoResposta {
  return {
    landing: paraLandingResposta(resultado.landing),
    publicacao: paraPublicacaoResposta(resultado.publicacao),
  };
}

export function paraPrecosResposta(precos: readonly PrecoLanding[]): PrecosLandingResposta {
  return {
    itens: precos.map((preco) => ({
      prazoHoras: preco.prazoHoras,
      precoCentavos: preco.preco.centavosComoNumero(),
    })),
  };
}
