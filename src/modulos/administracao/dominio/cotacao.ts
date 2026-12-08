import { PlataformaErros } from './plataforma.erros';

const FORMATO_VALOR = /^(\d{1,2})(?:\.(\d{1,4}))?$/;
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const MINIMO_DECIMOS_MILESIMOS = 10_000;
const MAXIMO_DECIMOS_MILESIMOS = 200_000;

export interface CotacaoInformada {
  /** Com 4 casas, ex.: `5.4321`. */
  valor: string;
  /** `AAAA-MM-DD`. */
  referenciaEm: string;
}

/**
 * Cotação do dólar informada pelo Super Admin (RF13): ponto decimal com até 4 casas, entre
 * 1,0000 e 20,0000, e data de referência válida e não futura (comparada com o dia UTC de
 * `agora`); senão, `PLATAFORMA_COTACAO_INVALIDA`.
 */
export function cotacaoValidada(
  valor: string,
  referenciaEm: string,
  agora: Date,
): CotacaoInformada {
  const partes = FORMATO_VALOR.exec(valor.trim());
  if (partes === null || !dataValida(referenciaEm)) throw PlataformaErros.cotacaoInvalida();
  const inteiros = Number(partes[1]);
  const fracao = (partes[2] ?? '').padEnd(4, '0');
  const decimosMilesimos = inteiros * 10_000 + Number(fracao);
  if (
    decimosMilesimos < MINIMO_DECIMOS_MILESIMOS ||
    decimosMilesimos > MAXIMO_DECIMOS_MILESIMOS ||
    referenciaEm > agora.toISOString().slice(0, 10)
  ) {
    throw PlataformaErros.cotacaoInvalida();
  }
  return { valor: `${String(inteiros)}.${fracao}`, referenciaEm };
}

function dataValida(data: string): boolean {
  if (!FORMATO_DATA.test(data)) return false;
  const instante = new Date(`${data}T00:00:00.000Z`);
  return !Number.isNaN(instante.getTime()) && instante.toISOString().slice(0, 10) === data;
}
