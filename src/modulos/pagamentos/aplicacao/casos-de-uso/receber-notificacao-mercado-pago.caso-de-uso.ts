import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  dentroDaTolerancia,
  lerAssinaturaWebhook,
  manifestoWebhook,
} from '../../dominio/assinatura-webhook';
import { PagamentosErros } from '../../dominio/pagamentos.erros';
import { OPCOES_PAGAMENTOS, type OpcoesPagamentos } from '../opcoes-pagamentos';
import { FILA_CONCILIACAO, type FilaConciliacaoPorta } from '../portas/fila-conciliacao.porta';
import {
  VALIDADOR_ASSINATURA_MERCADO_PAGO,
  type ValidadorAssinaturaMercadoPagoPorta,
} from '../portas/validador-assinatura.porta';

export interface NotificacaoMercadoPago {
  assinatura: string | undefined;
  requestId: string | undefined;
  /** `data.id` da query (id da order). */
  dataId: string | undefined;
  tipo: string | undefined;
}

export type ResultadoNotificacao = 'ENFILEIRADA' | 'IGNORADA';

/**
 * RF21 (fluxo 3, ADR-009): valida `x-signature` (tolerância de horário, HMAC em tempo
 * constante) e só enfileira a conciliação; nada do corpo é usado. `type` diferente de
 * `order` é aceito e ignorado.
 */
@Injectable()
export class ReceberNotificacaoMercadoPagoCasoDeUso {
  constructor(
    @Inject(VALIDADOR_ASSINATURA_MERCADO_PAGO)
    private readonly validador: ValidadorAssinaturaMercadoPagoPorta,
    @Inject(FILA_CONCILIACAO) private readonly fila: FilaConciliacaoPorta,
    @Inject(OPCOES_PAGAMENTOS) private readonly opcoes: OpcoesPagamentos,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(notificacao: NotificacaoMercadoPago): Promise<ResultadoNotificacao> {
    const assinatura = lerAssinaturaWebhook(notificacao.assinatura);
    if (assinatura === null) throw PagamentosErros.webhookAssinaturaInvalida('CABECALHO');
    if (
      !dentroDaTolerancia(
        assinatura.ts,
        this.relogio.agora(),
        this.opcoes.webhookToleranciaSegundos,
      )
    ) {
      throw PagamentosErros.webhookAssinaturaInvalida('HORARIO');
    }
    const manifesto = manifestoWebhook(notificacao.dataId, notificacao.requestId, assinatura.ts);
    if (!this.validador.confere(manifesto, assinatura.v1)) {
      throw PagamentosErros.webhookAssinaturaInvalida('ASSINATURA');
    }
    if (
      notificacao.tipo !== 'order' ||
      notificacao.dataId === undefined ||
      notificacao.dataId === ''
    ) {
      return 'IGNORADA';
    }
    await this.fila.conciliar(notificacao.dataId, assinatura.ts);
    return 'ENFILEIRADA';
  }
}
