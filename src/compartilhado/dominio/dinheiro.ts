/** Moedas aceitas. Custos de provedores podem vir em dólar (RF-ROT-02); venda é sempre em real. */
export type Moeda = 'BRL' | 'USD';

const SIMBOLOS: Record<Moeda, string> = { BRL: 'R$', USD: 'US$' };

/**
 * Violação de invariante do tipo Dinheiro. É erro de programação (não de negócio):
 * chega ao cliente como erro interno, com o detalhe só no log.
 */
export class ErroInvarianteDinheiro extends Error {
  override readonly name = 'ErroInvarianteDinheiro';
}

/**
 * Valor monetário imutável em centavos inteiros (ADR-006 do produto).
 * Nunca use number com casa decimal para dinheiro.
 */
export class Dinheiro {
  private constructor(
    readonly centavos: bigint,
    readonly moeda: Moeda,
  ) {}

  static deCentavos(centavos: bigint, moeda: Moeda = 'BRL'): Dinheiro {
    return new Dinheiro(centavos, moeda);
  }

  /** Converte o inteiro em centavos recebido em JSON (DP-19). Recusa fração e inteiro inseguro. */
  static deCentavosNumero(centavos: number, moeda: Moeda = 'BRL'): Dinheiro {
    if (!Number.isSafeInteger(centavos)) {
      throw new ErroInvarianteDinheiro('centavos precisa ser um inteiro seguro');
    }
    return new Dinheiro(BigInt(centavos), moeda);
  }

  static zero(moeda: Moeda = 'BRL'): Dinheiro {
    return new Dinheiro(0n, moeda);
  }

  somar(outro: Dinheiro): Dinheiro {
    this.exigirMesmaMoeda(outro);
    return new Dinheiro(this.centavos + outro.centavos, this.moeda);
  }

  subtrair(outro: Dinheiro): Dinheiro {
    this.exigirMesmaMoeda(outro);
    return new Dinheiro(this.centavos - outro.centavos, this.moeda);
  }

  multiplicarPor(fator: bigint): Dinheiro {
    return new Dinheiro(this.centavos * fator, this.moeda);
  }

  negar(): Dinheiro {
    return new Dinheiro(-this.centavos, this.moeda);
  }

  ehZero(): boolean {
    return this.centavos === 0n;
  }

  ehPositivo(): boolean {
    return this.centavos > 0n;
  }

  ehNegativo(): boolean {
    return this.centavos < 0n;
  }

  ehIgualA(outro: Dinheiro): boolean {
    return this.moeda === outro.moeda && this.centavos === outro.centavos;
  }

  ehMenorQue(outro: Dinheiro): boolean {
    this.exigirMesmaMoeda(outro);
    return this.centavos < outro.centavos;
  }

  ehMaiorQue(outro: Dinheiro): boolean {
    this.exigirMesmaMoeda(outro);
    return this.centavos > outro.centavos;
  }

  /** Inteiro em centavos para a borda HTTP (DP-19). Falha se não couber num inteiro seguro. */
  centavosComoNumero(): number {
    const numero = Number(this.centavos);
    if (!Number.isSafeInteger(numero)) {
      throw new ErroInvarianteDinheiro('valor fora do intervalo de inteiro seguro');
    }
    return numero;
  }

  /** Texto para mensagens ao usuário, ex.: "R$ 1.234,56" e "-R$ 0,05". */
  formatar(): string {
    const negativo = this.centavos < 0n;
    const absoluto = negativo ? -this.centavos : this.centavos;
    const inteiros = (absoluto / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const fracao = (absoluto % 100n).toString().padStart(2, '0');
    return `${negativo ? '-' : ''}${SIMBOLOS[this.moeda]} ${inteiros},${fracao}`;
  }

  private exigirMesmaMoeda(outro: Dinheiro): void {
    if (this.moeda !== outro.moeda) {
      throw new ErroInvarianteDinheiro(
        `operacao entre moedas diferentes: ${this.moeda} e ${outro.moeda}`,
      );
    }
  }
}
