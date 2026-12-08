import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_LANDINGS, type OpcoesLandings } from '../opcoes-landings';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { AvisarVencimentoLandingCasoDeUso } from './avisar-vencimento-landing.caso-de-uso';
import { VencerLandingCasoDeUso } from './vencer-landing.caso-de-uso';

/** Quantas landings a varredura trata por rodada (o resto fica para a próxima). */
export const LOTE_VARREDURA = 100;

export interface ResultadoVarredura {
  vencidas: number;
  avisadas: number;
}

/**
 * Agendador `landings-varredura`: vence e avisa o que os jobs atrasados perderam (Redis sem
 * o job, falha de processamento). Uma landing com erro não impede as outras.
 */
@Injectable()
export class VarrerLandingsCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
    private readonly vencer: VencerLandingCasoDeUso,
    private readonly avisar: AvisarVencimentoLandingCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VarrerLandingsCasoDeUso.name);
  }

  async executar(): Promise<ResultadoVarredura> {
    const agora = this.relogio.agora();
    const resultado: ResultadoVarredura = { vencidas: 0, avisadas: 0 };
    for (const landing of await this.landings.publicadasVencidas(agora, LOTE_VARREDURA)) {
      if (await this.tentar(landing.id, () => this.vencer.executar({ landingId: landing.id }))) {
        resultado.vencidas += 1;
      }
    }
    const ate = new Date(agora.getTime() + this.opcoes.avisoAntecedenciaMs);
    for (const landing of await this.landings.publicadasParaAvisar(agora, ate, LOTE_VARREDURA)) {
      if (await this.tentar(landing.id, () => this.avisar.executar({ landingId: landing.id }))) {
        resultado.avisadas += 1;
      }
    }
    return resultado;
  }

  private async tentar(landingId: string, acao: () => Promise<boolean>): Promise<boolean> {
    try {
      return await acao();
    } catch (erro) {
      this.logger.error({ err: erro, landingId }, 'falha na varredura da landing');
      return false;
    }
  }
}
