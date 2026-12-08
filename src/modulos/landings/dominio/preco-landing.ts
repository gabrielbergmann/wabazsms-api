import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { LandingErros } from './landing.erros';
import type { PrazoLanding } from './prazo-landing.valor';

/** Faixa aceita para o preço de um prazo: R$ 1,00 a R$ 1.000,00 (mesma faixa dos pedidos). */
export const PRECO_MINIMO_CENTAVOS = 100n;
export const PRECO_MAXIMO_CENTAVOS = 100_000n;

/** Preço vigente de um prazo (ADR-005). Sem linha, o prazo está indisponível (RF17). */
export interface PrecoLanding {
  prazoHoras: PrazoLanding;
  preco: Dinheiro;
  atualizadoEm: Date;
  atualizadoPorUsuarioId: string | null;
}

/** Valida o preço do Super Admin (spec 010); `null` remove o preço (prazo indisponível). */
export function precoLandingValidado(centavos: number | null): Dinheiro | null {
  if (centavos === null) return null;
  if (!Number.isSafeInteger(centavos)) throw LandingErros.precoInvalido();
  const valor = BigInt(centavos);
  if (valor < PRECO_MINIMO_CENTAVOS || valor > PRECO_MAXIMO_CENTAVOS) {
    throw LandingErros.precoInvalido();
  }
  return Dinheiro.deCentavos(valor);
}
