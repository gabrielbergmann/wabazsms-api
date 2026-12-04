/** JSON com chaves ordenadas, para o hash da requisição não depender da ordem dos campos. */
export function jsonCanonico(valor: unknown): string {
  if (valor === undefined) return '';
  return JSON.stringify(ordenar(valor));
}

function ordenar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor !== null && typeof valor === 'object') {
    const ordenado: Record<string, unknown> = {};
    for (const [chave, item] of Object.entries(valor).sort(([a], [b]) => a.localeCompare(b))) {
      ordenado[chave] = ordenar(item);
    }
    return ordenado;
  }
  return valor;
}
