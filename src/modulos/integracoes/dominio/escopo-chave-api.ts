/** Escopos da chave de API (spec 009, Design técnico): o que a chave pode fazer. */
export const ESCOPOS_CHAVE_API = ['NUMEROS_COMPRAR', 'PEDIDOS_LER', 'CARTEIRA_LER'] as const;

export type EscopoChaveApi = (typeof ESCOPOS_CHAVE_API)[number];

export function ehEscopoChaveApi(valor: string): valor is EscopoChaveApi {
  return (ESCOPOS_CHAVE_API as readonly string[]).includes(valor);
}
