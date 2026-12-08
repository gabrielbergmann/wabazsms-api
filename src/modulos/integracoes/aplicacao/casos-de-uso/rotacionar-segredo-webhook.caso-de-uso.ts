import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  SEGREDOS_INTEGRACOES,
  type SegredosIntegracoesPorta,
} from '../portas/segredos-integracoes.porta';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import {
  contextoSegredoWebhook,
  rastreioAuditoria,
  webhookDaOrganizacao,
} from './visoes-integracoes';

export interface EntradaRotacionarSegredoWebhook {
  organizacaoId: string;
  webhookId: string;
  usuarioId: string;
  ip?: string;
  rastreio?: string;
}

/**
 * RF19: segredo novo, mostrado uma vez. As próximas tentativas (inclusive de entregas já na
 * fila) assinam com ele, porque o envio decifra o segredo no momento da tentativa.
 */
@Injectable()
export class RotacionarSegredoWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(SEGREDOS_INTEGRACOES) private readonly segredos: SegredosIntegracoesPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaRotacionarSegredoWebhook): Promise<{ segredo: string }> {
    const segredo = this.segredos.gerarSegredoWebhook();
    await this.transacao.emTransacao(async () => {
      const webhook = webhookDaOrganizacao(
        await this.webhooks.bloquearPorId(entrada.webhookId),
        entrada.organizacaoId,
      );
      webhook.trocarSegredo(
        this.cifrador.cifrar(segredo, contextoSegredoWebhook(webhook.id)),
        this.relogio.agora(),
      );
      await this.webhooks.salvar(webhook);
      await this.auditoria.registrar({
        acao: 'integracoes.webhook_segredo_rotacionado',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'webhook',
        recursoId: webhook.id,
        ...rastreioAuditoria(entrada),
      });
    });
    return { segredo };
  }
}
