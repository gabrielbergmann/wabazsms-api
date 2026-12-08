import { LandingErros } from './landing.erros';

/** Prazos de publicação do RF-LP-02, em horas. */
export const PRAZOS_LANDING = [24, 48, 72] as const;

export type PrazoLanding = (typeof PRAZOS_LANDING)[number];

const MS_POR_HORA = 3_600_000;

export function ehPrazoLanding(valor: number): valor is PrazoLanding {
  return (PRAZOS_LANDING as readonly number[]).includes(valor);
}

/** Valida o prazo pedido: `LANDING_PRAZO_INVALIDO` fora de 24, 48 ou 72. */
export function prazoLanding(valor: number): PrazoLanding {
  if (!ehPrazoLanding(valor)) throw LandingErros.prazoInvalido();
  return valor;
}

export function prazoEmMs(prazo: PrazoLanding): number {
  return prazo * MS_POR_HORA;
}
