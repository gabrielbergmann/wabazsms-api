import { CarteiraErros } from './carteira.erros';
import { inicioDoDiaEmSaoPaulo } from '../../../compartilhado/dominio/fuso-sao-paulo';

export const DIAS_MAXIMOS_PERIODO = 366;
const UM_DIA_MS = 86_400_000;

/** Intervalo `[inicio, fim)` em UTC; `null` = sem limite daquele lado. */
export interface PeriodoExtrato {
  inicio: Date | null;
  fim: Date | null;
}

function dia(data: string): Date {
  const inicio = inicioDoDiaEmSaoPaulo(data);
  if (inicio === null) throw CarteiraErros.periodoInvalido();
  return inicio;
}

/**
 * Converte `de` e `ate` (`AAAA-MM-DD`, inclusivos, dias de São Paulo) no intervalo UTC (RF14).
 * Com as duas datas, `de` não pode passar de `ate` e o período tem no máximo 366 dias.
 */
export function periodoDoExtrato(de?: string, ate?: string): PeriodoExtrato {
  const inicio = de === undefined ? null : dia(de);
  if (ate === undefined) return { inicio, fim: null };
  const inicioUltimoDia = dia(ate);
  if (inicio !== null) {
    const dias = Math.round((inicioUltimoDia.getTime() - inicio.getTime()) / UM_DIA_MS) + 1;
    if (dias < 1 || dias > DIAS_MAXIMOS_PERIODO) throw CarteiraErros.periodoInvalido();
  }
  return { inicio, fim: dia(proximoDia(ate)) };
}

/** Dia seguinte no calendário (a data já foi validada por `dia`). */
function proximoDia(data: string): string {
  return new Date(Date.parse(`${data}T00:00:00Z`) + UM_DIA_MS).toISOString().slice(0, 10);
}
