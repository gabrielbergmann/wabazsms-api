import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_LANDINGS, type OpcoesLandings } from '../opcoes-landings';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';
import { ObjetosLanding } from './objetos-landing';

/** Tamanho do lote da limpeza diária (spec 008, Tarefas em segundo plano). */
export const LOTE_LIMPEZA = 100;

const MS_POR_DIA = 86_400_000;

/**
 * RF22 (agendador `landings-limpeza`): apaga as landings `VENCIDA` ou `RETIRADA` há mais de
 * `LANDING_RETENCAO_DIAS`, em lotes de 100, uma transação por landing. Devolve quantas.
 */
@Injectable()
export class ApagarLandingsVencidasCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_LANDINGS) private readonly opcoes: OpcoesLandings,
    private readonly objetos: ObjetosLanding,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ApagarLandingsVencidasCasoDeUso.name);
  }

  async executar(): Promise<number> {
    const agora = this.relogio.agora();
    const limite = new Date(agora.getTime() - this.opcoes.retencaoDias * MS_POR_DIA);
    let apagadas = 0;
    for (;;) {
      const lote = await this.landings.comRetencaoVencida(limite, LOTE_LIMPEZA);
      let doLote = 0;
      for (const candidata of lote) {
        if (await this.apagar(candidata.id, limite, agora)) doLote += 1;
      }
      apagadas += doLote;
      // Lote incompleto acabou; lote sem nenhum sucesso evita repetir para sempre os mesmos erros.
      if (lote.length < LOTE_LIMPEZA || doLote === 0) return apagadas;
    }
  }

  private async apagar(landingId: string, limite: Date, agora: Date): Promise<boolean> {
    try {
      return await this.transacao.emTransacao(async () => {
        const landing = await this.landings.bloquearPorId(landingId);
        if (landing?.retencaoVencida(limite) !== true) return false;
        await this.objetos.apagar(landing, agora);
        return true;
      });
    } catch (erro) {
      this.logger.error({ err: erro, landingId }, 'falha ao apagar landing vencida');
      return false;
    }
  }
}
