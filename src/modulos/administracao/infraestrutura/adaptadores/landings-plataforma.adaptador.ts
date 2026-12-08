import { Injectable } from '@nestjs/common';
import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import { ContarLandingsDaOrganizacaoCasoDeUso } from '../../../landings/aplicacao/casos-de-uso/contar-landings-da-organizacao.caso-de-uso';
import { DefinirPrecoLandingCasoDeUso } from '../../../landings/aplicacao/casos-de-uso/definir-preco-landing.caso-de-uso';
import type { LandingVisao } from '../../../landings/aplicacao/casos-de-uso/landing-visao';
import { ListarLandingsPlataformaCasoDeUso } from '../../../landings/aplicacao/casos-de-uso/listar-landings-plataforma.caso-de-uso';
import { ListarPrecosLandingCasoDeUso } from '../../../landings/aplicacao/casos-de-uso/listar-precos-landing.caso-de-uso';
import {
  type LandingPlataformaDetalhe as DetalheLanding,
  ObterLandingPlataformaCasoDeUso,
} from '../../../landings/aplicacao/casos-de-uso/obter-landing-plataforma.caso-de-uso';
import { RetirarLandingCasoDeUso } from '../../../landings/aplicacao/casos-de-uso/retirar-landing.caso-de-uso';
import type { AtorPlataforma } from '../../aplicacao/ator-plataforma';
import type { Pagina, PrazoLandingPlataforma } from '../../aplicacao/contratos-plataforma';
import type {
  FiltroLandingsPlataforma,
  LandingPlataforma,
  LandingPlataformaDetalhe,
  LandingsPlataformaPorta,
  PrecoLandingPlataforma,
  PublicacaoLandingPlataforma,
} from '../../aplicacao/portas/landings-plataforma.porta';
import { aoRecusar } from './erros-donos';

type PublicacaoLanding = DetalheLanding['publicacoes'][number];

const LANDING_NAO_ENCONTRADA = ['LANDING_NAO_ENCONTRADA'];

export function landingPlataforma(visao: LandingVisao): LandingPlataforma {
  const dados = visao.dados;
  return {
    id: dados.id,
    organizacaoId: dados.organizacaoId,
    nome: dados.nome,
    slug: dados.slug,
    status: visao.status,
    url: visao.url,
    conteudo: { ...dados.dados },
    publicadaPrimeiraVezEm: dados.publicadaPrimeiraVezEm,
    venceEm: dados.venceEm,
    retiradaEm: dados.retiradaEm,
    retiradaMotivo: dados.retiradaMotivo,
    criadoPorUsuarioId: dados.criadoPorUsuarioId,
    criadoEm: dados.criadoEm,
    atualizadoEm: dados.atualizadoEm,
  };
}

function publicacaoPlataforma(publicacao: PublicacaoLanding): PublicacaoLandingPlataforma {
  return {
    id: publicacao.id,
    tipo: publicacao.tipo,
    prazoHoras: publicacao.prazoHoras,
    preco: publicacao.preco,
    venceEmAntes: publicacao.venceEmAntes,
    venceEmDepois: publicacao.venceEmDepois,
    criadoPorUsuarioId: publicacao.criadoPorUsuarioId,
    criadoEm: publicacao.criadoEm,
  };
}

/** Landings, retirada e preços por prazo pelos casos de uso exportados da 008. */
@Injectable()
export class LandingsPlataformaAdaptador implements LandingsPlataformaPorta {
  constructor(
    private readonly listarLandings: ListarLandingsPlataformaCasoDeUso,
    private readonly obterLanding: ObterLandingPlataformaCasoDeUso,
    private readonly retirarLanding: RetirarLandingCasoDeUso,
    private readonly contarLandings: ContarLandingsDaOrganizacaoCasoDeUso,
    private readonly listarPrecos: ListarPrecosLandingCasoDeUso,
    private readonly definirPrecoLanding: DefinirPrecoLandingCasoDeUso,
  ) {}

  async listar(filtro: FiltroLandingsPlataforma): Promise<Pagina<LandingPlataforma>> {
    const pagina = await this.listarLandings.executar(filtro);
    return { ...pagina, itens: pagina.itens.map(landingPlataforma) };
  }

  async obter(landingId: string): Promise<LandingPlataformaDetalhe | null> {
    const detalhe = await aoRecusar(
      this.obterLanding.executar({ landingId }),
      LANDING_NAO_ENCONTRADA,
      null,
    );
    if (detalhe === null) return null;
    return {
      landing: landingPlataforma(detalhe.landing),
      publicacoes: detalhe.publicacoes.map(publicacaoPlataforma),
    };
  }

  async retirar(entrada: {
    landingId: string;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<boolean> {
    const retirada = this.retirarLanding.executar({
      landingId: entrada.landingId,
      motivo: entrada.motivo,
      usuarioId: entrada.ator.usuarioId,
      ...(entrada.ator.ip === undefined ? {} : { ip: entrada.ator.ip }),
      ...(entrada.ator.rastreio === undefined ? {} : { rastreio: entrada.ator.rastreio }),
    });
    return (await aoRecusar(retirada, LANDING_NAO_ENCONTRADA, null)) !== null;
  }

  contarDaOrganizacao(organizacaoId: string): Promise<number> {
    return this.contarLandings.executar(organizacaoId);
  }

  async precos(): Promise<PrecoLandingPlataforma[]> {
    return (await this.listarPrecos.executar()).map((preco) => ({ ...preco }));
  }

  async definirPreco(
    prazoHoras: PrazoLandingPlataforma,
    preco: Dinheiro,
    ator: AtorPlataforma,
  ): Promise<PrecoLandingPlataforma> {
    const gravado = await this.definirPrecoLanding.executar({
      prazoHoras,
      precoCentavos: preco.centavosComoNumero(),
      usuarioId: ator.usuarioId,
      ...(ator.ip === undefined ? {} : { ip: ator.ip }),
      ...(ator.rastreio === undefined ? {} : { rastreio: ator.rastreio }),
    });
    if (gravado === null) throw new Error('A 008 não devolveu o preço gravado.');
    return { ...gravado };
  }
}
