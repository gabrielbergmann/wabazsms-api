import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';

/**
 * Executa a chamada a um módulo dono e devolve `valorQuandoErro` quando ele recusa com um dos
 * códigos informados (ex.: "não encontrado" vira `null`, que o caso de uso da plataforma
 * traduz para o próprio 404). Qualquer outro erro sobe sem mudança.
 */
export async function aoRecusar<T, R>(
  chamada: Promise<T>,
  codigos: readonly string[],
  valorQuandoErro: R,
): Promise<T | R> {
  try {
    return await chamada;
  } catch (erro) {
    if (erro instanceof ErroDominio && codigos.includes(erro.codigo)) return valorQuandoErro;
    throw erro;
  }
}

/** Data ISO (como os donos devolvem em JSON) para `Date`. */
export function data(texto: string): Date;
export function data(texto: string | null): Date | null;
export function data(texto: string | null): Date | null {
  return texto === null ? null : new Date(texto);
}
