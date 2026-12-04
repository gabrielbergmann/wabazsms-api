export type OrigemTaxaEntrega = 'MEDIDA' | 'DECLARADA' | 'PADRAO';

export interface TaxaEntrega {
  /** Percentual com uma casa (ex.: 88.9). Não é dinheiro: `number` é aceito. */
  percentual: number;
  /** Tentativas que entraram na conta (com número e terminadas, sem cancelamento do cliente). */
  amostra: number;
  origem: OrigemTaxaEntrega;
}

export interface EntradaTaxaEntrega {
  sucessos: number;
  falhas: number;
  taxaDeclarada: number | null;
  amostraMinima: number;
  taxaPadraoPercentual: number;
}

/**
 * Taxa de entrega (RF08, ADR-006): sucessos ÷ (sucessos + falhas) quando a amostra atinge o
 * mínimo; senão a taxa declarada pelo fornecedor, ou a taxa padrão.
 */
export function calcularTaxaEntrega(entrada: EntradaTaxaEntrega): TaxaEntrega {
  const amostra = entrada.sucessos + entrada.falhas;
  if (amostra >= entrada.amostraMinima && amostra > 0) {
    return {
      percentual: Math.round((entrada.sucessos * 1000) / amostra) / 10,
      amostra,
      origem: 'MEDIDA',
    };
  }
  if (entrada.taxaDeclarada !== null) {
    return { percentual: entrada.taxaDeclarada, amostra, origem: 'DECLARADA' };
  }
  return { percentual: entrada.taxaPadraoPercentual, amostra, origem: 'PADRAO' };
}
