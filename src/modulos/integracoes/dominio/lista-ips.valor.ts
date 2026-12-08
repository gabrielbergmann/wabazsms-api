import { type FaixaIp, faixaContem, lerEnderecoIp, lerFaixaIp } from './endereco-ip';
import { IntegracoesErros } from './integracoes.erros';

export const MAXIMO_IPS_PERMITIDOS = 20;

/**
 * IPs permitidos de uma chave de API (RF07): IPv4 ou IPv6, com ou sem CIDR. Lista vazia
 * aceita qualquer IP. Os textos são guardados como o Admin escreveu (sem espaços, minúsculas,
 * sem repetição).
 */
export class ListaIps {
  private constructor(
    private readonly textos: readonly string[],
    private readonly faixas: readonly FaixaIp[],
  ) {}

  static criar(entradas: readonly string[]): ListaIps {
    const textos = [...new Set(entradas.map((entrada) => entrada.trim().toLowerCase()))];
    if (textos.length > MAXIMO_IPS_PERMITIDOS) {
      throw IntegracoesErros.ipsInvalidos(textos.length);
    }
    const faixas: FaixaIp[] = [];
    for (const texto of textos) {
      const faixa = lerFaixaIp(texto);
      if (faixa === null) throw IntegracoesErros.ipsInvalidos(textos.length);
      faixas.push(faixa);
    }
    return new ListaIps(textos, faixas);
  }

  get vazia(): boolean {
    return this.textos.length === 0;
  }

  /** IP do cliente (proxy confiável da 001). IP ilegível só passa com a lista vazia. */
  permite(ip: string): boolean {
    if (this.vazia) return true;
    const endereco = lerEnderecoIp(ip);
    if (endereco === null) return false;
    return this.faixas.some((faixa) => faixaContem(faixa, endereco));
  }

  paraTextos(): string[] {
    return [...this.textos];
  }
}
