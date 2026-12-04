/** Partes do cabeçalho `x-signature` do Mercado Pago: `ts=<instante>,v1=<hmac hex>`. */
export interface AssinaturaWebhook {
  ts: string;
  v1: string;
}

/** Lê `ts` e `v1`; `null` se faltar algum ou se `v1` não for hexadecimal. */
export function lerAssinaturaWebhook(cabecalho: string | undefined): AssinaturaWebhook | null {
  if (cabecalho === undefined) return null;
  const partes = new Map<string, string>();
  for (const trecho of cabecalho.split(',')) {
    const separador = trecho.indexOf('=');
    if (separador > 0) {
      partes.set(trecho.slice(0, separador).trim(), trecho.slice(separador + 1).trim());
    }
  }
  const ts = partes.get('ts');
  const v1 = partes.get('v1');
  if (ts === undefined || v1 === undefined || !/^\d+$/.test(ts) || !/^[0-9a-f]+$/i.test(v1)) {
    return null;
  }
  return { ts, v1: v1.toLowerCase() };
}

/**
 * Manifesto assinado (guia do Mercado Pago, notificações): `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`,
 * com `data.id` em minúsculas quando alfanumérico e sem os trechos ausentes.
 */
export function manifestoWebhook(
  dataId: string | undefined,
  requestId: string | undefined,
  ts: string,
): string {
  let manifesto = '';
  if (dataId !== undefined && dataId !== '') {
    manifesto += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  }
  if (requestId !== undefined && requestId !== '') manifesto += `request-id:${requestId};`;
  return `${manifesto}ts:${ts};`;
}

/** `ts` pode vir em milissegundos ou segundos; dentro da tolerância nos dois sentidos. */
export function dentroDaTolerancia(ts: string, agora: Date, toleranciaSegundos: number): boolean {
  const numero = Number(ts);
  const instanteMs = numero < 1e12 ? numero * 1000 : numero;
  return Math.abs(agora.getTime() - instanteMs) <= toleranciaSegundos * 1000;
}
