import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { inicioDoDiaEmSaoPaulo } from '../../../compartilhado/dominio/fuso-sao-paulo';

export const DIAS_MAXIMOS_PERIODO_PEDIDOS = 366;
const UM_DIA_MS = 86_400_000;

/** Intervalo `[inicio, fim)` em UTC; lado ausente = sem limite. */
export interface PeriodoPedidos {
  inicio?: Date;
  fim?: Date;
}

function dia(data: string, campo: 'de' | 'ate'): Date {
  const inicio = inicioDoDiaEmSaoPaulo(data);
  if (inicio === null) {
    throw new ErroValidacao([{ campo, mensagem: 'Use uma data válida no formato AAAA-MM-DD.' }]);
  }
  return inicio;
}

/**
 * RF23: `de` e `ate` (`AAAA-MM-DD`, inclusivos, dias de São Paulo) viram o intervalo UTC; com
 * as duas datas, `de` não passa de `ate` e o período tem no máximo 366 dias.
 */
export function periodoDosPedidos(de?: string, ate?: string): PeriodoPedidos {
  const inicio = de === undefined ? undefined : dia(de, 'de');
  if (ate === undefined) return inicio === undefined ? {} : { inicio };
  const inicioUltimoDia = dia(ate, 'ate');
  if (inicio !== undefined) {
    const dias = Math.round((inicioUltimoDia.getTime() - inicio.getTime()) / UM_DIA_MS) + 1;
    if (dias < 1 || dias > DIAS_MAXIMOS_PERIODO_PEDIDOS) {
      throw new ErroValidacao([
        { campo: 'ate', mensagem: 'O período deve ter de 1 a 366 dias, com "de" antes de "ate".' },
      ]);
    }
  }
  const proximo = new Date(Date.parse(`${ate}T00:00:00Z`) + UM_DIA_MS).toISOString().slice(0, 10);
  const fim = dia(proximo, 'ate');
  return inicio === undefined ? { fim } : { inicio, fim };
}
