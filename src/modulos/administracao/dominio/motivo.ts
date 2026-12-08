import { PlataformaErros } from './plataforma.erros';

export const MOTIVO_MINIMO = 10;
export const MOTIVO_MAXIMO = 500;

/**
 * Motivo das ações da plataforma (RF17, RF19, RF23, RF25, RF27): sem espaços nas pontas, de 10
 * a 500 caracteres; fora disso, `PLATAFORMA_MOTIVO_OBRIGATORIO`.
 */
export function motivoValidado(texto: string | undefined): string {
  const motivo = texto?.trim() ?? '';
  if (motivo.length < MOTIVO_MINIMO || motivo.length > MOTIVO_MAXIMO) {
    throw PlataformaErros.motivoObrigatorio(MOTIVO_MINIMO, MOTIVO_MAXIMO);
  }
  return motivo;
}
