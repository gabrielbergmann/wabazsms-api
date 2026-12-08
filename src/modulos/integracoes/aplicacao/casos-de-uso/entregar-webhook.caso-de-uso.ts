import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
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
import type {
  DesfechoTentativa,
  EntregaWebhook,
  ResultadoEnvioWebhook,
} from '../../dominio/entrega-webhook.entidade';
import type { WebhookSaida } from '../../dominio/webhook-saida.entidade';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../opcoes-integracoes';
import { ASSINADOR_WEBHOOK, type AssinadorWebhookPorta } from '../portas/assinador-webhook.porta';
import {
  CLIENTE_HTTP_WEBHOOK,
  type ClienteHttpWebhookPorta,
} from '../portas/cliente-http-webhook.porta';
import {
  ENTREGA_WEBHOOK_REPOSITORIO,
  type EntregaWebhookRepositorio,
} from '../portas/entrega-webhook.repositorio';
import {
  NOTIFICADOR_INTEGRACOES,
  type NotificadorIntegracoesPorta,
} from '../portas/notificador-integracoes.porta';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import { contextoSegredoWebhook } from './visoes-integracoes';

export const USER_AGENT_WEBHOOKS = 'WabazSMS-Webhooks/1';
export const MOTIVO_WEBHOOK_INATIVO = 'webhook inativo ou removido';

/** Tentativa sem sucesso que ainda tem nova chance no ciclo: a fila repete com espera. */
export class TentativaWebhookSemSucesso extends Error {
  override readonly name = 'TentativaWebhookSemSucesso';

  constructor(
    readonly entregaId: string,
    readonly tentativa: number,
  ) {
    super(`entrega ${entregaId} sem sucesso na tentativa ${String(tentativa)}`);
  }
}

export interface EntradaEntregarWebhook {
  entregaId: string;
  /** Tentativa atual dentro do ciclo da fila (1 a `tentativasDoCiclo`). */
  tentativaDoCiclo: number;
  tentativasDoCiclo: number;
}

export type ResultadoEntregarWebhook = DesfechoTentativa | 'IGNORADA';

/**
 * Uma tentativa de entrega (RF21 a RF24; Design técnico, Entrega passo 3): decifra o segredo,
 * assina `<timestamp>.<corpo>` com o carimbo do momento, envia o corpo gravado e registra a
 * tentativa. Sem sucesso e com tentativa sobrando, lança `TentativaWebhookSemSucesso` para a
 * fila repetir; na última, a entrega termina `FALHOU` e conta para a desativação do webhook.
 */
@Injectable()
export class EntregarWebhookCasoDeUso {
  constructor(
    @Inject(ENTREGA_WEBHOOK_REPOSITORIO) private readonly entregas: EntregaWebhookRepositorio,
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(CLIENTE_HTTP_WEBHOOK) private readonly cliente: ClienteHttpWebhookPorta,
    @Inject(ASSINADOR_WEBHOOK) private readonly assinador: AssinadorWebhookPorta,
    @Inject(NOTIFICADOR_INTEGRACOES) private readonly notificador: NotificadorIntegracoesPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EntregarWebhookCasoDeUso.name);
  }

  async executar(entrada: EntradaEntregarWebhook): Promise<ResultadoEntregarWebhook> {
    const entrega = await this.entregas.buscarPorId(entrada.entregaId);
    if (!entrega?.estaPendente()) return 'IGNORADA';
    const webhook = await this.webhooks.buscarPorId(entrega.webhookId);
    if (!webhook?.ativo) return this.falharSemEnviar(entrega.id);

    const iniciadaEm = this.relogio.agora();
    const resultado = await this.enviar(entrega, webhook, iniciadaEm);
    const desfecho = await this.registrar(entrada, resultado, iniciadaEm);
    this.logger.info(
      {
        webhookId: entrega.webhookId,
        entregaId: entrega.id,
        tentativa: entrada.tentativaDoCiclo,
        statusHttp: resultado.statusHttp,
        duracaoMs: resultado.duracaoMs,
        desfecho,
      },
      'tentativa de entrega de webhook',
    );
    if (desfecho === 'REPETIR') {
      throw new TentativaWebhookSemSucesso(entrega.id, entrada.tentativaDoCiclo);
    }
    return desfecho;
  }

  private enviar(
    entrega: EntregaWebhook,
    webhook: WebhookSaida,
    iniciadaEm: Date,
  ): Promise<ResultadoEnvioWebhook> {
    const segredo = this.cifrador.decifrar(
      webhook.segredoCifrado,
      contextoSegredoWebhook(webhook.id),
    );
    const timestamp = Math.floor(iniciadaEm.getTime() / 1000);
    return this.cliente.enviar({
      url: webhook.url,
      corpo: entrega.corpo,
      tempoLimiteMs: this.opcoes.webhooksTempoLimiteMs,
      cabecalhos: {
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT_WEBHOOKS,
        'X-WabazSMS-Evento': entrega.tipoEvento,
        'X-WabazSMS-Evento-Id': entrega.eventoId,
        'X-WabazSMS-Entrega-Id': entrega.id,
        'X-WabazSMS-Timestamp': String(timestamp),
        'X-WabazSMS-Assinatura': this.assinador.assinar(segredo, timestamp, entrega.corpo),
      },
    });
  }

  private registrar(
    entrada: EntradaEntregarWebhook,
    resultado: ResultadoEnvioWebhook,
    iniciadaEm: Date,
  ): Promise<ResultadoEntregarWebhook> {
    return this.transacao.emTransacao(async () => {
      const entrega = await this.entregas.bloquearPorId(entrada.entregaId);
      // Apagada (webhook removido) ou encerrada por outro job enquanto enviava.
      if (!entrega?.estaPendente()) return 'IGNORADA';
      const agora = this.relogio.agora();
      const { tentativa, desfecho } = entrega.registrarTentativa({
        tentativaId: this.geradorId.gerar(),
        resultado,
        iniciadaEm,
        ultimaDoCiclo: entrada.tentativaDoCiclo >= entrada.tentativasDoCiclo,
        agora,
      });
      await this.entregas.registrarTentativa(tentativa);
      await this.entregas.salvar(entrega);
      if (desfecho !== 'REPETIR') await this.contarNoWebhook(entrega.webhookId, desfecho, agora);
      return desfecho;
    });
  }

  /** RF24: sucesso zera as falhas seguidas; `FALHOU` soma e pode desativar o webhook. */
  private async contarNoWebhook(
    webhookId: string,
    desfecho: 'ENTREGUE' | 'FALHOU',
    agora: Date,
  ): Promise<void> {
    const webhook = await this.webhooks.bloquearPorId(webhookId);
    if (webhook === null) return;
    if (desfecho === 'ENTREGUE') {
      if (webhook.registrarEntregaComSucesso(agora)) await this.webhooks.salvar(webhook);
      return;
    }
    const desativou = webhook.registrarEntregaFalha(this.opcoes.webhooksFalhasParaDesativar, agora);
    await this.webhooks.salvar(webhook);
    if (!desativou) return;
    await this.auditoria.registrar({
      acao: 'integracoes.webhook_desativado',
      atorTipo: 'SISTEMA',
      organizacaoId: webhook.organizacaoId,
      recursoTipo: 'webhook',
      recursoId: webhook.id,
      dados: { falhasSeguidas: webhook.falhasSeguidas },
    });
    await this.notificador.webhookDesativado({
      organizacaoId: webhook.organizacaoId,
      webhookId: webhook.id,
      url: webhook.url,
      falhasSeguidas: webhook.falhasSeguidas,
      desativadoEm: agora,
    });
    this.logger.warn(
      { webhookId: webhook.id, falhasSeguidas: webhook.falhasSeguidas },
      'webhook desativado por falhas seguidas',
    );
  }

  /** Webhook inativo ou removido: a entrega termina `FALHOU` sem enviar e sem contar falha. */
  private async falharSemEnviar(entregaId: string): Promise<ResultadoEntregarWebhook> {
    return this.transacao.emTransacao(async () => {
      const entrega = await this.entregas.bloquearPorId(entregaId);
      if (!entrega?.estaPendente()) return 'IGNORADA';
      entrega.falharSemEnviar(MOTIVO_WEBHOOK_INATIVO, this.relogio.agora());
      await this.entregas.salvar(entrega);
      return 'FALHOU';
    });
  }
}
