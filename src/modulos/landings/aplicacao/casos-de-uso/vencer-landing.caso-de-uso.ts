import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { LANDING_REPOSITORIO, type LandingRepositorio } from '../portas/landing.repositorio';

export interface EntradaVencerLanding {
  landingId: string;
  /** Vencimento para o qual o job foi agendado; renovada depois, o job não tem efeito. */
  venceEm?: Date;
}

/** RF21: grava `VENCIDA` (job `retirar-landing` e varredura). Devolve se mudou. */
@Injectable()
export class VencerLandingCasoDeUso {
  constructor(
    @Inject(LANDING_REPOSITORIO) private readonly landings: LandingRepositorio,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar(entrada: EntradaVencerLanding): Promise<boolean> {
    return this.transacao.emTransacao(async () => {
      const landing = await this.landings.bloquearPorId(entrada.landingId);
      if (landing === null) return false;
      if (!landing.vencer(this.relogio.agora(), entrada.venceEm)) return false;
      await this.landings.salvar(landing);
      return true;
    });
  }
}
