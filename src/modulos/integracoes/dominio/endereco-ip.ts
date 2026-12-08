/**
 * Endereço IP como número (spec 009, `ListaIps`). Leitura própria, sem `node:net`, porque o
 * domínio não importa nada de fora dele. IPv4 com quatro octetos decimais; IPv6 com `::` e
 * IPv4 embutido no fim. IPv4 mapeado em IPv6 (`::ffff:a.b.c.d`, como o Node entrega o IP do
 * cliente num socket de pilha dupla) vira o IPv4.
 */
export interface EnderecoIp {
  versao: 4 | 6;
  valor: bigint;
}

const BITS: Readonly<Record<4 | 6, number>> = { 4: 32, 6: 128 };
const OCTETO = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const GRUPO = /^[0-9a-f]{1,4}$/;
const MASCARA_IPV4 = 0xffffffffn;

function lerIpv4(texto: string): bigint | null {
  const partes = texto.split('.');
  if (partes.length !== 4) return null;
  let valor = 0n;
  for (const parte of partes) {
    if (!OCTETO.test(parte)) return null;
    valor = (valor << 8n) | BigInt(parte);
  }
  return valor;
}

/** Grupos de 16 bits de um lado do `::` (o último pode ser um IPv4 embutido). */
function lerGrupos(texto: string, permiteIpv4NoFim: boolean): bigint[] | null {
  if (texto === '') return [];
  const partes = texto.split(':');
  const grupos: bigint[] = [];
  for (const [indice, parte] of partes.entries()) {
    const ultima = indice === partes.length - 1;
    if (ultima && permiteIpv4NoFim && parte.includes('.')) {
      const ipv4 = lerIpv4(parte);
      if (ipv4 === null) return null;
      grupos.push(ipv4 >> 16n, ipv4 & 0xffffn);
    } else if (GRUPO.test(parte)) {
      grupos.push(BigInt(`0x${parte}`));
    } else {
      return null;
    }
  }
  return grupos;
}

function lerIpv6(texto: string): bigint | null {
  const metades = texto.split('::');
  if (metades.length > 2) return null;
  const [esquerda = '', direita] = metades;
  const comprimido = direita !== undefined;
  const inicio = lerGrupos(esquerda, !comprimido);
  const fim = comprimido ? lerGrupos(direita, true) : [];
  if (inicio === null || fim === null) return null;
  const faltam = 8 - inicio.length - fim.length;
  if (comprimido ? faltam < 1 : faltam !== 0) return null;
  const grupos = [...inicio, ...Array.from({ length: faltam }, () => 0n), ...fim];
  return grupos.reduce((valor, grupo) => (valor << 16n) | grupo, 0n);
}

/** Lê um IP (sem colchetes, sem zona); `null` se o texto não for um IP. */
export function lerEnderecoIp(texto: string): EnderecoIp | null {
  const normalizado = texto.trim().toLowerCase();
  const ipv4 = lerIpv4(normalizado);
  if (ipv4 !== null) return { versao: 4, valor: ipv4 };
  if (!normalizado.includes(':')) return null;
  const ipv6 = lerIpv6(normalizado);
  if (ipv6 === null) return null;
  if (ipv6 >> 32n === 0xffffn) return { versao: 4, valor: ipv6 & MASCARA_IPV4 };
  return { versao: 6, valor: ipv6 };
}

/** Faixa `endereco/prefixo` (CIDR); um IP sozinho é a faixa de um endereço. */
export interface FaixaIp {
  versao: 4 | 6;
  rede: bigint;
  prefixo: number;
}

export function lerFaixaIp(texto: string): FaixaIp | null {
  const [endereco = '', prefixoTexto, ...resto] = texto.trim().split('/');
  if (resto.length > 0) return null;
  const ip = lerEnderecoIp(endereco);
  if (ip === null) return null;
  const bits = BITS[ip.versao];
  if (prefixoTexto === undefined) return { versao: ip.versao, rede: ip.valor, prefixo: bits };
  if (!/^\d{1,3}$/.test(prefixoTexto)) return null;
  const prefixo = Number(prefixoTexto);
  // IPv4 mapeado com prefixo de IPv6 (ex.: `::ffff:10.0.0.0/104`) não é aceito: ambíguo.
  if (endereco.includes(':') && ip.versao === 4) return null;
  if (prefixo > bits) return null;
  return { versao: ip.versao, rede: ip.valor >> BigInt(bits - prefixo), prefixo };
}

export function faixaContem(faixa: FaixaIp, ip: EnderecoIp): boolean {
  if (faixa.versao !== ip.versao) return false;
  return ip.valor >> BigInt(BITS[ip.versao] - faixa.prefixo) === faixa.rede;
}
