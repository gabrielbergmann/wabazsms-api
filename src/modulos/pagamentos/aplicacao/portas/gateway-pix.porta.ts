import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { DadosCobranca } from '../../dominio/recarga.entidade';
import type { SituacaoCobranca } from '../../dominio/situacao-cobranca';

export const GATEWAY_PIX = Symbol('GATEWAY_PIX');

export interface NovaCobranca {
  /** Também a chave de idempotência e o `external_reference` (ADR-008). */
  recargaId: string;
  valor: Dinheiro;
  emailPagador: string;
  descricao: string;
}

export interface CobrancaCriada extends DadosCobranca {
  situacao: SituacaoCobranca;
}

export interface CobrancaConsultada {
  situacao: SituacaoCobranca;
  valorPago: Dinheiro | null;
  /** `external_reference` da order (o id da recarga); `null` se veio vazio. */
  recargaId: string | null;
  /** `status/status_detail` do gateway, para gravar e para o log. */
  detalhe: string;
}

/**
 * Cobrança Pix no gateway (Mercado Pago Orders ou Pix simulado). Falhas saem como
 * `ErroGatewayPix` (temporária ou definitiva), nunca com corpo ou token.
 */
export interface GatewayPixPorta {
  criarCobranca(cobranca: NovaCobranca): Promise<CobrancaCriada>;
  consultarCobranca(referenciaGateway: string): Promise<CobrancaConsultada>;
}
