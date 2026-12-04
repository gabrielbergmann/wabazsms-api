import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_NOTIFICACOES, type OpcoesNotificacoes } from '../opcoes-notificacoes';
import {
  NOTIFICACAO_REPOSITORIO,
  type NotificacaoRepositorio,
} from '../portas/notificacao.repositorio';

export const LOTE_LIMPEZA = 1000;
const UM_DIA_MS = 86_400_000;

/** Apaga notificações com mais de `NOTIFICACOES_RETENCAO_DIAS`, em lotes de 1 000 (RF27). */
@Injectable()
export class LimparNotificacoesAntigasCasoDeUso {
  constructor(
    @Inject(NOTIFICACAO_REPOSITORIO) private readonly notificacoes: NotificacaoRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_NOTIFICACOES) private readonly opcoes: OpcoesNotificacoes,
  ) {}

  async executar(): Promise<{ apagadas: number }> {
    const limite = new Date(this.relogio.agora().getTime() - this.opcoes.retencaoDias * UM_DIA_MS);
    let apagadas = 0;
    for (;;) {
      const lote = await this.notificacoes.apagarAntigas(limite, LOTE_LIMPEZA);
      apagadas += lote;
      if (lote < LOTE_LIMPEZA) return { apagadas };
    }
  }
}
