import { inicioDoDiaEmSaoPaulo } from '../../../compartilhado/dominio/fuso-sao-paulo';
import { PlataformaErros } from './plataforma.erros';

export const DIAS_PADRAO_PAINEL = 30;
export const DIAS_MAXIMOS_PERIODO = 366;
const UM_DIA_MS = 86_400_000;

/** Intervalo `[inicio, fim)` em UTC. */
export interface Periodo {
  inicio: Date;
  fim: Date;
}

/**
 * Período do painel (RF29): `[de, ate)` em UTC; sem `ate`, agora; sem `de`, 30 dias antes do
 * fim. O início vem antes do fim e o período tem no máximo 366 dias; senão,
 * `PLATAFORMA_PERIODO_INVALIDO`.
 */
export function periodoDoPainel(entrada: { de?: Date; ate?: Date; agora: Date }): Periodo {
  const fim = entrada.ate ?? entrada.agora;
  const inicio = entrada.de ?? new Date(fim.getTime() - DIAS_PADRAO_PAINEL * UM_DIA_MS);
  const duracao = fim.getTime() - inicio.getTime();
  if (duracao <= 0 || duracao > DIAS_MAXIMOS_PERIODO * UM_DIA_MS) {
    throw PlataformaErros.periodoInvalido(DIAS_MAXIMOS_PERIODO);
  }
  return { inicio, fim };
}

/** Intervalo dos filtros de listagem; lado ausente = sem limite. */
export interface PeriodoAberto {
  inicio?: Date;
  fim?: Date;
}

function inicioDoDia(data: string): Date {
  const inicio = inicioDoDiaEmSaoPaulo(data);
  if (inicio === null) throw PlataformaErros.periodoInvalido(DIAS_MAXIMOS_PERIODO);
  return inicio;
}

/**
 * Filtro `de`/`ate` das listagens (`AAAA-MM-DD`, inclusivos, dias de São Paulo, como nas rotas
 * do app) convertido para `[inicio, fim)` em UTC. Com as duas datas, `de` não passa de `ate` e o
 * período tem no máximo 366 dias.
 */
export function periodoDosDias(de?: string, ate?: string): PeriodoAberto {
  const inicio = de === undefined ? undefined : inicioDoDia(de);
  if (ate === undefined) return inicio === undefined ? {} : { inicio };
  const inicioUltimoDia = inicioDoDia(ate);
  if (inicio !== undefined) {
    const dias = Math.round((inicioUltimoDia.getTime() - inicio.getTime()) / UM_DIA_MS) + 1;
    if (dias < 1 || dias > DIAS_MAXIMOS_PERIODO) {
      throw PlataformaErros.periodoInvalido(DIAS_MAXIMOS_PERIODO);
    }
  }
  const proximo = new Date(Date.parse(`${ate}T00:00:00Z`) + UM_DIA_MS).toISOString().slice(0, 10);
  const fim = inicioDoDia(proximo);
  return inicio === undefined ? { fim } : { inicio, fim };
}
