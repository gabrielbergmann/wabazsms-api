import type { Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type {
  CobrancaConsultada,
  CobrancaCriada,
  GatewayPixPorta,
  NovaCobranca,
} from '../../aplicacao/portas/gateway-pix.porta';
import type { PixSimuladoPorta } from '../../aplicacao/portas/pix-simulado.porta';

export const ARMAZENAMENTO_PIX_SIMULADO = Symbol('ARMAZENAMENTO_PIX_SIMULADO');

/** Cobrança guardada pelo Pix simulado (Redis `pix-simulado:<referencia>`, 24 h). */
export interface CobrancaSimulada {
  situacao: 'AGUARDANDO' | 'PAGA';
  valorCentavos: number;
  valorPagoCentavos: number | null;
  expiraEmMs: number;
}

export interface ArmazenamentoPixSimulado {
  gravar(referencia: string, cobranca: CobrancaSimulada): Promise<void>;
  ler(referencia: string): Promise<CobrancaSimulada | null>;
}

const PREFIXO = 'SIM-';

/**
 * Pix simulado do ambiente local (RF30, ADR-010, DP-16): mesma porta do Mercado Pago, sem
 * rede. A referência é `SIM-<recargaId>` (a mesma recarga devolve a mesma cobrança, como a
 * chave de idempotência do Mercado Pago); Copia e Cola `PIX-SIMULADO-<recargaId>`, sem QR Code
 * nem link. Sem registro (TTL vencido) ou depois do prazo, a cobrança está expirada.
 */
export class PixSimuladoAdaptador implements GatewayPixPorta, PixSimuladoPorta {
  constructor(
    private readonly armazenamento: ArmazenamentoPixSimulado,
    private readonly relogio: Relogio,
    private readonly expiracaoSegundos: number,
  ) {}

  async criarCobranca(cobranca: NovaCobranca): Promise<CobrancaCriada> {
    const referencia = `${PREFIXO}${cobranca.recargaId}`;
    const existente = await this.armazenamento.ler(referencia);
    const atual = existente ?? {
      situacao: 'AGUARDANDO' as const,
      valorCentavos: cobranca.valor.centavosComoNumero(),
      valorPagoCentavos: null,
      expiraEmMs: this.relogio.agora().getTime() + this.expiracaoSegundos * 1000,
    };
    if (existente === null) await this.armazenamento.gravar(referencia, atual);
    return {
      referenciaGateway: referencia,
      pagamentoGatewayId: null,
      copiaECola: `PIX-SIMULADO-${cobranca.recargaId}`,
      qrCodeBase64: null,
      linkPagamento: null,
      expiraEm: new Date(atual.expiraEmMs),
      situacao: 'AGUARDANDO',
      situacaoGateway: 'simulado/aguardando',
    };
  }

  async consultarCobranca(referenciaGateway: string): Promise<CobrancaConsultada> {
    const recargaId = referenciaGateway.startsWith(PREFIXO)
      ? referenciaGateway.slice(PREFIXO.length)
      : null;
    const cobranca = await this.armazenamento.ler(referenciaGateway);
    if (cobranca?.situacao === 'PAGA') {
      return {
        situacao: 'PAGA',
        valorPago: Dinheiro.deCentavosNumero(cobranca.valorPagoCentavos ?? cobranca.valorCentavos),
        recargaId,
        detalhe: 'simulado/pago',
      };
    }
    if (cobranca === null || this.relogio.agora().getTime() > cobranca.expiraEmMs) {
      return { situacao: 'EXPIRADA', valorPago: null, recargaId, detalhe: 'simulado/expirado' };
    }
    return { situacao: 'AGUARDANDO', valorPago: null, recargaId, detalhe: 'simulado/aguardando' };
  }

  async pagar(referenciaGateway: string, valorPago: Dinheiro): Promise<boolean> {
    const cobranca = await this.armazenamento.ler(referenciaGateway);
    if (cobranca === null) return false;
    await this.armazenamento.gravar(referenciaGateway, {
      ...cobranca,
      situacao: 'PAGA',
      valorPagoCentavos: valorPago.centavosComoNumero(),
    });
    return true;
  }
}
