import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from '../portas/agendador-tentativas.porta';
import {
  ASSINATURA_WEBHOOK_CHIPSMS,
  type AssinaturaWebhookPorta,
} from '../portas/assinatura-webhook.porta';
import {
  DEDUPLICADOR_WEBHOOK,
  type DeduplicadorWebhookPorta,
} from '../portas/deduplicador-webhook.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from '../portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { contextoSegredoWebhook } from './configurar-provedor.caso-de-uso';

/** Eventos da ChipSMS que levam a uma consulta (os demais são aceitos e ignorados). */
const EVENTOS_CONSULTA = new Set(['sms.received', 'purchase.cancelled']);
const DEDUPLICACAO_SEGUNDOS = 86_400;

export interface WebhookChipSmsEntrada {
  corpoBruto: Uint8Array | null;
  timestamp: string | undefined;
  assinatura: string | undefined;
  entrega: string | undefined;
  /** Corpo já lido pela borda; `null` se não tiver o formato esperado. */
  evento: { tipo: string; compraId: string } | null;
}

export type ResultadoWebhook = 'ENFILEIRADA' | 'REPETIDA' | 'IGNORADA' | 'DESCONHECIDA';

/**
 * Webhook da ChipSMS (fluxo 7; RF15): assinatura HMAC-SHA256 de `timestamp.corpo` em tempo
 * constante, tolerância de horário, deduplicação por `X-ChipSMS-Delivery` e só então uma
 * consulta imediata da tentativa (ADR-007: o código nunca vem do corpo).
 */
@Injectable()
export class ReceberWebhookChipSmsCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(AGENDADOR_TENTATIVAS) private readonly agendador: AgendadorTentativasPorta,
    @Inject(DEDUPLICADOR_WEBHOOK) private readonly deduplicador: DeduplicadorWebhookPorta,
    @Inject(ASSINATURA_WEBHOOK_CHIPSMS) private readonly assinatura: AssinaturaWebhookPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_PROVEDORES) private readonly opcoes: OpcoesProvedores,
  ) {}

  async executar(entrada: WebhookChipSmsEntrada): Promise<ResultadoWebhook> {
    const provedor = await this.provedores.buscarPorCodigo('CHIPSMS');
    const segredoCifrado = provedor?.dados.segredoWebhookCifrado ?? null;
    if (provedor === null || segredoCifrado === null) {
      throw ProvedoresErros.webhookAssinaturaInvalida('SEM_SEGREDO');
    }
    const { corpoBruto, timestamp, assinatura, entrega } = entrada;
    if (
      corpoBruto === null ||
      timestamp === undefined ||
      assinatura === undefined ||
      entrega === undefined
    ) {
      throw ProvedoresErros.webhookAssinaturaInvalida('CABECALHOS');
    }
    const enviadoEm = lerHorario(timestamp);
    const diferencaMs =
      enviadoEm === null ? Infinity : Math.abs(this.relogio.agora().getTime() - enviadoEm);
    if (diferencaMs > this.opcoes.webhookToleranciaSegundos * 1000) {
      throw ProvedoresErros.webhookAssinaturaInvalida('HORARIO');
    }
    const segredo = this.cifrador.decifrar(segredoCifrado, contextoSegredoWebhook('CHIPSMS'));
    if (!this.assinatura.confere({ corpoBruto, timestamp, assinatura, segredo })) {
      throw ProvedoresErros.webhookAssinaturaInvalida('ASSINATURA');
    }

    if (!(await this.deduplicador.marcarSeNova(`chipsms:${entrega}`, DEDUPLICACAO_SEGUNDOS))) {
      return 'REPETIDA';
    }
    if (entrada.evento === null || !EVENTOS_CONSULTA.has(entrada.evento.tipo)) return 'IGNORADA';
    const tentativa = await this.tentativas.buscarPorReferencia(
      provedor.id,
      entrada.evento.compraId,
    );
    if (tentativa === null) return 'DESCONHECIDA';
    await this.agendador.agendarConsultaWebhook(tentativa.id, entrega);
    return 'ENFILEIRADA';
  }
}

/** Aceita segundos ou milissegundos desde a época, ou data ISO 8601. */
function lerHorario(valor: string): number | null {
  if (/^\d{1,13}$/.test(valor)) {
    const numero = Number(valor);
    return valor.length <= 10 ? numero * 1000 : numero;
  }
  const data = Date.parse(valor);
  return Number.isNaN(data) ? null : data;
}
