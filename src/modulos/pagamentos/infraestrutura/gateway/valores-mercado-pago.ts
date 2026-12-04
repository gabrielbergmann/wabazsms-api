import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { SituacaoCobranca } from '../../dominio/situacao-cobranca';

/** Centavos para o texto decimal do Mercado Pago, sem ponto flutuante: 5000n → "50.00". */
export function centavosParaDecimal(valor: Dinheiro): string {
  const centavos = valor.centavos;
  if (centavos < 0n) throw new RangeError('valor negativo');
  const reais = centavos / 100n;
  const resto = (centavos % 100n).toString().padStart(2, '0');
  return `${reais.toString()}.${resto}`;
}

/** Texto decimal do Mercado Pago ("50", "50.5", "50.00") para `Dinheiro`; `null` se inválido. */
export function decimalParaDinheiro(texto: string | undefined): Dinheiro | null {
  if (texto === undefined) return null;
  const partes = /^(\d+)(?:\.(\d{1,2}))?$/.exec(texto.trim());
  if (partes === null) return null;
  const reais = BigInt(partes[1] ?? '0');
  const centavos = BigInt((partes[2] ?? '0').padEnd(2, '0'));
  return Dinheiro.deCentavos(reais * 100n + centavos);
}

/**
 * Mapa de status da order (spec 004, `GatewayPixPorta`). Desconhecido volta `null` para o
 * adaptador registrar `warn` e tratar como `AGUARDANDO` (conservador: não credita).
 */
export function situacaoDaOrder(status: string, detalhe: string): SituacaoCobranca | null {
  switch (status) {
    case 'processed':
      if (detalhe === 'accredited') return 'PAGA';
      if (detalhe === 'partially_refunded') return 'ESTORNADA';
      return null;
    case 'action_required':
    case 'processing':
    case 'created':
      return 'AGUARDANDO';
    case 'expired':
      return 'EXPIRADA';
    case 'canceled':
      return 'CANCELADA';
    case 'failed':
      return detalhe === 'expired' ? 'EXPIRADA' : 'FALHOU';
    case 'refunded':
      return 'ESTORNADA';
    case 'charged_back':
      return 'CONTESTADA';
    default:
      return null;
  }
}
