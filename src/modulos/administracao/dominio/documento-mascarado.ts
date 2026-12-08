/**
 * Documento mascarado nas respostas da plataforma (RNF04): CPF `***.456.789-**` e CNPJ
 * `**.345.678/0001-**`. Número fora do tamanho esperado sai todo mascarado.
 */
export function mascararDocumento(tipo: 'CPF' | 'CNPJ', numero: string): string {
  const n = numero.replace(/\D/g, '');
  if (tipo === 'CPF') {
    return n.length === 11 ? `***.${n.slice(3, 6)}.${n.slice(6, 9)}-**` : '***.***.***-**';
  }
  return n.length === 14
    ? `**.${n.slice(2, 5)}.${n.slice(5, 8)}/${n.slice(8, 12)}-**`
    : '**.***.***/****-**';
}
