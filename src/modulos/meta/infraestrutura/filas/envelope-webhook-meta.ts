import { z } from 'zod';
import type { AlteracaoWebhookMeta } from '../../aplicacao/casos-de-uso/processar-webhook-meta.caso-de-uso';

/**
 * Envelope do webhook da WhatsApp Business Account (guia `meta-whatsapp.md`, tabela de
 * webhooks): `{ object, entry: [{ id: <WABA>, changes: [{ field, value }] }] }`. Lido item a
 * item e tolerante: uma `entry` ou `change` fora do formato é descartada sozinha, sem levar as
 * demais; campo opcional em formato inesperado vira nulo; `field` desconhecido vira `outro`.
 */
const envelope = z.object({ object: z.string(), entry: z.array(z.unknown()) });
const entrada = z.object({ id: z.string().min(1), changes: z.array(z.unknown()).default([]) });
const mudanca = z.object({ field: z.string().min(1), value: z.unknown() });

/** Texto opcional: ausente ou em outro formato vira nulo. */
const textoOpcional = z
  .unknown()
  .optional()
  .transform((valor) => (typeof valor === 'string' ? valor : null));

/** `waba_ban_state` chega como lista nos exemplos da Meta; texto puro também é aceito. */
const estadoBanimento = z
  .unknown()
  .optional()
  .transform((valor) => {
    if (typeof valor === 'string') return valor;
    if (Array.isArray(valor) && typeof valor[0] === 'string') return valor[0];
    return null;
  });

/** Teto de números: só inteiro não negativo; outro formato vira nulo. */
const quantidade = z
  .unknown()
  .optional()
  .transform((valor) =>
    typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 ? valor : null,
  );

const atualizacaoConta = z.object({
  event: z.string().min(1),
  ban_info: z
    .unknown()
    .optional()
    .transform((valor) =>
      typeof valor === 'object' && valor !== null && 'waba_ban_state' in valor
        ? estadoBanimento.parse(valor.waba_ban_state)
        : null,
    ),
});

const atualizacaoNome = z.object({
  display_phone_number: z.string().min(1),
  requested_verified_name: textoOpcional,
  decision: textoOpcional,
  rejection_reason: textoOpcional,
});

const atualizacaoQualidade = z.object({
  display_phone_number: z.string().min(1),
  max_daily_conversations_per_business: textoOpcional,
});

const atualizacaoCapacidade = z.object({
  max_daily_conversations_per_business: textoOpcional,
  max_phone_numbers_per_business: quantidade,
  max_phone_numbers_per_waba: quantidade,
});

const alertaConta = z.object({
  alert_type: textoOpcional,
  alert_info: z
    .unknown()
    .optional()
    .transform((valor) =>
      typeof valor === 'object' && valor !== null && 'alert_type' in valor
        ? textoOpcional.parse(valor.alert_type)
        : null,
    ),
});

function alteracao(field: string, metaWabaId: string, valor: unknown): AlteracaoWebhookMeta {
  const outro: AlteracaoWebhookMeta = { campo: 'outro', metaWabaId, nome: field };
  switch (field) {
    case 'account_update': {
      const lido = atualizacaoConta.safeParse(valor);
      if (!lido.success) return outro;
      return {
        campo: 'account_update',
        metaWabaId,
        evento: lido.data.event,
        estadoBanimento: lido.data.ban_info,
      };
    }
    case 'phone_number_name_update': {
      const lido = atualizacaoNome.safeParse(valor);
      if (!lido.success) return outro;
      return {
        campo: 'phone_number_name_update',
        metaWabaId,
        numeroExibicao: lido.data.display_phone_number,
        nomeSolicitado: lido.data.requested_verified_name,
        decisao: lido.data.decision,
        motivoRecusa: lido.data.rejection_reason,
      };
    }
    case 'phone_number_quality_update': {
      const lido = atualizacaoQualidade.safeParse(valor);
      if (!lido.success) return outro;
      return {
        campo: 'phone_number_quality_update',
        metaWabaId,
        numeroExibicao: lido.data.display_phone_number,
        limite: lido.data.max_daily_conversations_per_business,
      };
    }
    case 'business_capability_update': {
      const lido = atualizacaoCapacidade.safeParse(valor);
      if (!lido.success) return outro;
      return {
        campo: 'business_capability_update',
        metaWabaId,
        limite: lido.data.max_daily_conversations_per_business,
        maxNumeros:
          lido.data.max_phone_numbers_per_business ?? lido.data.max_phone_numbers_per_waba ?? null,
      };
    }
    case 'account_alerts': {
      const lido = alertaConta.safeParse(valor);
      if (!lido.success) return outro;
      return {
        campo: 'account_alerts',
        metaWabaId,
        tipoAlerta: lido.data.alert_type ?? lido.data.alert_info,
      };
    }
    default:
      return outro;
  }
}

/** Alterações do corpo; vazio se o envelope não for de WhatsApp Business Account. */
export function lerEnvelopeWebhookMeta(corpo: unknown): AlteracaoWebhookMeta[] {
  const lido = envelope.safeParse(corpo);
  if (!lido.success || lido.data.object !== 'whatsapp_business_account') return [];
  const alteracoes: AlteracaoWebhookMeta[] = [];
  for (const item of lido.data.entry) {
    const conta = entrada.safeParse(item);
    if (!conta.success) continue;
    for (const bruta of conta.data.changes) {
      const lida = mudanca.safeParse(bruta);
      if (lida.success) alteracoes.push(alteracao(lida.data.field, conta.data.id, lida.data.value));
    }
  }
  return alteracoes;
}
