import { Dinheiro } from './dinheiro';

/**
 * Limites de cada recarga Pix (RF-CAR-02): constantes do produto, não configuração. Ficam no
 * compartilhado porque a carteira os mostra no resumo e os pagamentos os validam (spec 004).
 */
export const RECARGA_MINIMA = Dinheiro.deCentavos(1_000n);
export const RECARGA_MAXIMA = Dinheiro.deCentavos(200_000n);

export function ehValorDeRecargaPermitido(valor: Dinheiro): boolean {
  return !valor.ehMenorQue(RECARGA_MINIMA) && !valor.ehMaiorQue(RECARGA_MAXIMA);
}
