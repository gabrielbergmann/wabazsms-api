import {
  EVENTO_TESTE_WEBHOOK,
  type TipoEventoEntrega,
  type TipoEventoWebhook,
} from './tipo-evento-webhook';

export const MENSAGEM_EVENTO_TESTE = 'Teste de webhook do WabazSMS.';

/**
 * Campos públicos do pedido no evento (spec 009, Contratos): sem provedor, sem custo, sem
 * texto do SMS. O código recebido só entra em `pedido.codigo_recebido` (RF28).
 */
export interface PedidoEventoWebhook {
  id: string;
  nivel: string;
  status: string;
  numeroTelefone: string | null;
  codigoRecebido: string | null;
  precoCentavos: number;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface RecargaEventoWebhook {
  id: string;
  valorCentavos: number;
  confirmadaEm: Date;
  saldoDisponivelCentavos: number;
}

type TipoEventoPedido = Exclude<TipoEventoWebhook, 'carteira.recarga_confirmada'>;

export type DadosEventoWebhook =
  | { tipo: TipoEventoPedido; pedido: PedidoEventoWebhook }
  | { tipo: 'carteira.recarga_confirmada'; recarga: RecargaEventoWebhook }
  | { tipo: typeof EVENTO_TESTE_WEBHOOK };

export interface EnvelopeEventoWebhook {
  eventoId: string;
  organizacaoId: string;
  criadoEm: Date;
  dados: DadosEventoWebhook;
}

function dadosDoPedido(tipo: TipoEventoPedido, pedido: PedidoEventoWebhook) {
  return {
    pedido: {
      id: pedido.id,
      nivel: pedido.nivel,
      status: pedido.status,
      numeroTelefone: pedido.numeroTelefone,
      ...(tipo === 'pedido.codigo_recebido' ? { codigoRecebido: pedido.codigoRecebido } : {}),
      precoCentavos: pedido.precoCentavos,
      criadoEm: pedido.criadoEm.toISOString(),
      atualizadoEm: pedido.atualizadoEm.toISOString(),
    },
  };
}

function dadosDoEvento(dados: DadosEventoWebhook): Record<string, unknown> {
  if (dados.tipo === EVENTO_TESTE_WEBHOOK) return { mensagem: MENSAGEM_EVENTO_TESTE };
  if (dados.tipo === 'carteira.recarga_confirmada') {
    const { recarga } = dados;
    return {
      recarga: {
        id: recarga.id,
        valorCentavos: recarga.valorCentavos,
        confirmadaEm: recarga.confirmadaEm.toISOString(),
      },
      saldoDisponivelCentavos: recarga.saldoDisponivelCentavos,
    };
  }
  return dadosDoPedido(dados.tipo, dados.pedido);
}

/**
 * Serializa o corpo do evento uma única vez (ADR-007): o texto é gravado na entrega e
 * assinado exatamente como foi gravado, em toda tentativa e reenvio.
 */
export function serializarCorpoEvento(envelope: EnvelopeEventoWebhook): string {
  const tipo: TipoEventoEntrega = envelope.dados.tipo;
  return JSON.stringify({
    id: envelope.eventoId,
    tipo,
    criadoEm: envelope.criadoEm.toISOString(),
    organizacaoId: envelope.organizacaoId,
    dados: dadosDoEvento(envelope.dados),
  });
}
