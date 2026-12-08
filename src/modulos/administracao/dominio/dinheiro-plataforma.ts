import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { PlataformaErros } from './plataforma.erros';

/** Faixa do preço de nível e de prazo da landing (RF11): R$ 1,00 a R$ 1.000,00. */
export const PRECO_MINIMO = Dinheiro.deCentavos(100n);
export const PRECO_MAXIMO = Dinheiro.deCentavos(100_000n);

/** Preço do Super Admin (RF11); fora da faixa, `PLATAFORMA_PRECO_INVALIDO`. */
export function precoValidado(centavos: number): Dinheiro {
  if (!Number.isSafeInteger(centavos))
    throw PlataformaErros.precoInvalido(PRECO_MINIMO, PRECO_MAXIMO);
  const preco = Dinheiro.deCentavosNumero(centavos);
  if (preco.ehMenorQue(PRECO_MINIMO) || preco.ehMaiorQue(PRECO_MAXIMO)) {
    throw PlataformaErros.precoInvalido(PRECO_MINIMO, PRECO_MAXIMO);
  }
  return preco;
}

/**
 * Valor do ajuste manual (RF25, RF26, ADR-003): inteiro com sinal, diferente de zero, com valor
 * absoluto até o teto configurado (`PLATAFORMA_AJUSTE_MAXIMO_CENTAVOS`).
 */
export function ajusteValidado(centavos: number, maximo: Dinheiro): Dinheiro {
  if (!Number.isSafeInteger(centavos) || centavos === 0) throw PlataformaErros.ajusteInvalido();
  const valor = Dinheiro.deCentavosNumero(centavos);
  const absoluto = valor.ehPositivo() ? valor : valor.negar();
  if (absoluto.ehMaiorQue(maximo)) throw PlataformaErros.ajusteAcimaDoLimite(maximo);
  return valor;
}

/** Valor do estorno manual (RF27): inteiro positivo; o teto é o estornável do pedido (RF28). */
export function estornoValidado(centavos: number, estornavel: Dinheiro): Dinheiro {
  if (!Number.isSafeInteger(centavos) || centavos <= 0) {
    throw PlataformaErros.estornoInvalido(estornavel);
  }
  const valor = Dinheiro.deCentavosNumero(centavos);
  if (valor.ehMaiorQue(estornavel)) throw PlataformaErros.estornoInvalido(estornavel);
  return valor;
}
