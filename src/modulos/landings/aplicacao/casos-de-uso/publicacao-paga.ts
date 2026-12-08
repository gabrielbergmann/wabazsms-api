import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { Landing, MudancaVencimento } from '../../dominio/landing.entidade';
import { LandingErros } from '../../dominio/landing.erros';
import { type PrazoLanding, prazoLanding } from '../../dominio/prazo-landing.valor';
import {
  novaPublicacao,
  type PublicacaoLanding,
  type TipoPublicacaoLanding,
} from '../../dominio/publicacao-landing';
import { OPCOES_LANDINGS, type OpcoesLandings } from '../opcoes-landings';
import {
  AGENDADOR_LANDINGS,
  type AgendadorLandingsPorta,
} from '../portas/agendador-landings.porta';
import { CARTEIRA_LANDINGS, type CarteiraLandingsPorta } from '../portas/carteira-landings.porta';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import {
  PRECO_LANDING_REPOSITORIO,
  type PrecoLandingRepositorio,
} from '../portas/preco-landing.repositorio';
import {
  PUBLICACAO_LANDING_REPOSITORIO,
  type PublicacaoLandingRepositorio,
} from '../portas/publicacao-landing.repositorio';
import { landingDaOrganizacao, type LandingVisao, MontadorLandings } from './landing-visao';

export interface EntradaPublicacaoPaga {
  organizacaoId: string;
  landingId: string;
  prazoHoras: number;
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

export interface ResultadoPublicacao {
  landing: LandingVisao;
  publicacao: PublicacaoLanding;
}

const ACOES: Record<TipoPublicacaoLanding, { auditoria: string; descricao: string }> = {
  PUBLICACAO: { auditoria: 'landing.publicada', descricao: 'Publicação' },
  RENOVACAO: { auditoria: 'landing.renovada', descricao: 'Renovação' },
};

/**
 * Fluxo de publicação (RF13) e renovação (RF18), numa transação só (ADR-006): bloqueia a
 * landing, lê o preço vigente, muda o estado (o domínio recusa antes de cobrar), cobra da
 * carteira com a referência da publicação, grava publicação, landing e auditoria. Depois do
 * commit agenda a retirada e o aviso do novo vencimento.
 */
@Injectable()
export class PublicacaoPaga {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(PUBLICACAO_LANDING_REPOSITORIO)
    private readonly publicacoes: PublicacaoLandingRepositorio,
    @Inject(PRECO_LANDING_REPOSITORIO) private readonly precos: PrecoLandingRepositorio,
    @Inject(CARTEIRA_LANDINGS) private readonly carteira: CarteiraLandingsPorta,
    @Inject(AGENDADOR_LANDINGS) private readonly agendador: AgendadorLandingsPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
    private readonly montador: MontadorLandings,
  ) {}

  async executar(
    tipo: TipoPublicacaoLanding,
    entrada: EntradaPublicacaoPaga,
    mudar: (landing: Landing, prazo: PrazoLanding, agora: Date) => MudancaVencimento,
  ): Promise<ResultadoPublicacao> {
    const prazo = prazoLanding(entrada.prazoHoras);
    const { landing, publicacao } = await this.transacao.emTransacao(async () => {
      const atual = landingDaOrganizacao(
        await this.landings.bloquearPorId(entrada.landingId),
        entrada.organizacaoId,
      );
      const preco = await this.precos.buscar(prazo);
      if (preco === null) throw LandingErros.precoIndisponivel(prazo);
      const agora = this.relogio.agora();
      const mudanca = mudar(atual, prazo, agora);
      const nova = novaPublicacao({
        id: this.geradorId.gerar(),
        organizacaoId: atual.organizacaoId,
        landingId: atual.id,
        tipo,
        prazo,
        preco: preco.preco,
        mudanca,
        usuarioId: entrada.usuarioId,
        agora,
      });
      await this.carteira.cobrar({
        organizacaoId: atual.organizacaoId,
        publicacaoId: nova.id,
        valor: nova.preco,
        usuarioId: entrada.usuarioId,
        descricao: `${ACOES[tipo].descricao} da landing ${String(atual.slug)} por ${String(prazo)} h`,
      });
      await this.publicacoes.inserir(nova);
      await this.landings.salvar(atual);
      await this.auditoria.registrar({
        acao: ACOES[tipo].auditoria,
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: atual.organizacaoId,
        recursoTipo: 'landing',
        recursoId: atual.id,
        ...(entrada.ip === undefined ? {} : { ip: entrada.ip }),
        ...(entrada.rastreio === undefined ? {} : { rastreio: entrada.rastreio }),
        dados: {
          publicacaoId: nova.id,
          prazoHoras: prazo,
          valorCentavos: nova.preco.centavos.toString(),
          venceEm: nova.venceEmDepois.toISOString(),
        },
      });
      this.agendar(atual.id, nova.venceEmDepois);
      return { landing: atual, publicacao: nova };
    });
    return { landing: await this.montador.visao(landing), publicacao };
  }

  private agendar(landingId: string, venceEm: Date): void {
    const avisarEm = new Date(venceEm.getTime() - this.opcoes.avisoAntecedenciaMs);
    this.transacao.aposConfirmar(async () => {
      await this.agendador.agendarVencimento(landingId, venceEm);
      await this.agendador.agendarAviso(landingId, venceEm, avisarEm);
    });
  }
}
