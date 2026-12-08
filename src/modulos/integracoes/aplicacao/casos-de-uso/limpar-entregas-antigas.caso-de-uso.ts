import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../opcoes-integracoes';
import {
  ENTREGA_WEBHOOK_REPOSITORIO,
  type EntregaWebhookRepositorio,
} from '../portas/entrega-webhook.repositorio';

const DIA_MS = 24 * 60 * 60 * 1000;

/** RNF05: rotina diária que apaga entregas e tentativas mais antigas que a retenção. */
@Injectable()
export class LimparEntregasAntigasCasoDeUso {
  constructor(
    @Inject(ENTREGA_WEBHOOK_REPOSITORIO) private readonly entregas: EntregaWebhookRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
  ) {}

  executar(): Promise<number> {
    const limite = new Date(
      this.relogio.agora().getTime() - this.opcoes.webhooksRetencaoDias * DIA_MS,
    );
    return this.entregas.apagarCriadasAntes(limite);
  }
}
