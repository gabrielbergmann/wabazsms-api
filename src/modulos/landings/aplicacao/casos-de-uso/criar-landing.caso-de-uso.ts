import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { dadosIniciais, type SecoesLanding } from '../../dominio/dados-landing';
import { Landing } from '../../dominio/landing.entidade';
import { LandingErros } from '../../dominio/landing.erros';
import { SlugLanding } from '../../dominio/slug-landing.valor';
import { OPCOES_LANDINGS, type OpcoesLandings } from '../opcoes-landings';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { type LandingVisao, MontadorLandings } from './landing-visao';

/** Tentativas de sufixo numérico antes de desistir do slug automático. */
export const TENTATIVAS_SLUG = 50;

export interface EntradaCriarLanding {
  organizacaoId: string;
  usuarioId: string;
  nome: string;
  /** Sem slug, ele é gerado do nome da empresa (ou do nome da landing). */
  slug?: string;
  dados?: SecoesLanding;
}

/**
 * RF01: cria a landing em `RASCUNHO` na organização ativa, com slug único entre as não
 * apagadas e o limite `LANDING_MAXIMO_POR_ORGANIZACAO`.
 */
@Injectable()
export class CriarLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
    private readonly montador: MontadorLandings,
  ) {}

  async executar(entrada: EntradaCriarLanding): Promise<LandingVisao> {
    const landing = await this.transacao.emTransacao(async () => {
      const existentes = await this.landings.contarNaoApagadas(entrada.organizacaoId);
      if (existentes >= this.opcoes.maximoPorOrganizacao) {
        throw LandingErros.limiteOrganizacao(this.opcoes.maximoPorOrganizacao);
      }
      const agora = this.relogio.agora();
      const nova = Landing.criar({
        id: this.geradorId.gerar(),
        organizacaoId: entrada.organizacaoId,
        nome: entrada.nome,
        slug: await this.slug(entrada),
        dados: dadosIniciais(),
        criadoPorUsuarioId: entrada.usuarioId,
        agora,
      });
      // Landing nova não tem imagem: identidade visual com imagem citada é recusada.
      if (entrada.dados !== undefined) nova.atualizarDados(entrada.dados, [], agora);
      await this.landings.inserir(nova);
      return nova;
    });
    return this.montador.visao(landing);
  }

  private async slug(entrada: EntradaCriarLanding): Promise<SlugLanding> {
    if (entrada.slug !== undefined) {
      const slug = SlugLanding.criar(entrada.slug);
      if (await this.landings.slugEmUso(slug.valor)) throw LandingErros.slugIndisponivel();
      return slug;
    }
    const nomeEmpresa = entrada.dados?.empresa?.nomeEmpresa?.trim();
    const base = SlugLanding.baseDoNome(
      nomeEmpresa === undefined || nomeEmpresa === '' ? entrada.nome : nomeEmpresa,
    );
    for (let n = 1; n <= TENTATIVAS_SLUG; n += 1) {
      const candidato = SlugLanding.candidato(base, n);
      if (!(await this.landings.slugEmUso(candidato.valor))) return candidato;
    }
    throw LandingErros.slugIndisponivel();
  }
}
