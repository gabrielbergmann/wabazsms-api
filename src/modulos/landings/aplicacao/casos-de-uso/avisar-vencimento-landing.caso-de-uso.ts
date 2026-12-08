import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_LANDINGS, type OpcoesLandings } from '../opcoes-landings';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import {
  NOTIFICADOR_LANDINGS,
  type NotificadorLandingsPorta,
} from '../portas/notificador-landings.porta';
import {
  PUBLICACAO_LANDING_REPOSITORIO,
  type PublicacaoLandingRepositorio,
} from '../portas/publicacao-landing.repositorio';

export interface EntradaAvisarVencimento {
  landingId: string;
  /** Vencimento do job; o aviso de um vencimento antigo (renovado) não gera notificação. */
  venceEm?: Date;
}

/**
 * RF20: notificação `landing.perto_de_vencer` uma vez por vencimento (grava
 * `avisoVencimentoPara` e a notificação na mesma transação). Devolve se avisou.
 */
@Injectable()
export class AvisarVencimentoLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(PUBLICACAO_LANDING_REPOSITORIO)
    private readonly publicacoes: PublicacaoLandingRepositorio,
    @Inject(NOTIFICADOR_LANDINGS) private readonly notificador: NotificadorLandingsPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
  ) {}

  executar(entrada: EntradaAvisarVencimento): Promise<boolean> {
    return this.transacao.emTransacao(async () => {
      const landing = await this.landings.bloquearPorId(entrada.landingId);
      if (landing === null) return false;
      const agora = this.relogio.agora();
      const avisou = landing.registrarAviso(
        agora,
        this.opcoes.avisoAntecedenciaMs,
        entrada.venceEm,
      );
      const venceEm = landing.venceEm;
      if (!avisou || venceEm === null) return false;
      await this.landings.salvar(landing);
      await this.notificador.avisarPertoDeVencer({
        organizacaoId: landing.organizacaoId,
        landingId: landing.id,
        nome: landing.paraProps().nome,
        venceEm,
        publicadorId: await this.publicacoes.ultimoPublicador(landing.id),
      });
      return true;
    });
  }
}
