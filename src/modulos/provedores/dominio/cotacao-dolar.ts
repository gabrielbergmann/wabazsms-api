import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { ProvedoresErros } from './provedores.erros';

const MICRO = 1_000_000n;
const MINIMO_MICRO = 1n * MICRO;
const MAXIMO_MICRO = 20n * MICRO;
const FORMATO = /^(\d{1,2})(?:\.(\d{1,6}))?$/;
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const UM_DIA_MS = 86_400_000;

export type OrigemCotacao = 'REGISTRADA' | 'AMBIENTE';

/**
 * Cotação do dólar em reais (DP-20, ADR-005). Guardada em micro-unidades `bigint`
 * (5.432100 = 5_432_100n): nada de ponto flutuante na conversão de custo.
 */
export class CotacaoDolar {
  private constructor(
    readonly micro: bigint,
    /** Dia da cotação (meia-noite UTC). */
    readonly informadaEm: Date,
    readonly origem: OrigemCotacao,
  ) {}

  /** `valor` com ponto decimal e até 6 casas, entre 1 e 20; `data` em `AAAA-MM-DD`. */
  static deTexto(valor: string, data: string, origem: OrigemCotacao): CotacaoDolar {
    const partes = FORMATO.exec(valor);
    const informadaEm = CotacaoDolar.lerData(data);
    if (partes === null || informadaEm === null) throw ProvedoresErros.cotacaoInvalida();
    const inteiros = BigInt(partes[1] ?? '0');
    const fracao = BigInt((partes[2] ?? '').padEnd(6, '0'));
    const micro = inteiros * MICRO + fracao;
    if (micro < MINIMO_MICRO || micro > MAXIMO_MICRO) throw ProvedoresErros.cotacaoInvalida();
    return new CotacaoDolar(micro, informadaEm, origem);
  }

  /** Reconstrói a partir do banco (já validada na gravação). */
  static deMicro(micro: bigint, informadaEm: Date, origem: OrigemCotacao): CotacaoDolar {
    return new CotacaoDolar(micro, informadaEm, origem);
  }

  /** Texto com 6 casas, ex.: "5.432100". */
  formatar(): string {
    return CotacaoDolar.formatarMicro(this.micro);
  }

  static formatarMicro(micro: bigint): string {
    return `${(micro / MICRO).toString()}.${(micro % MICRO).toString().padStart(6, '0')}`;
  }

  /** Data no formato `AAAA-MM-DD`. */
  dataTexto(): string {
    return this.informadaEm.toISOString().slice(0, 10);
  }

  /** Mais de `dias` dias desde a data informada (DP-20: aviso de cotação velha). */
  estaDesatualizada(agora: Date, dias: number): boolean {
    return agora.getTime() - this.informadaEm.getTime() > dias * UM_DIA_MS;
  }

  /**
   * Converte para reais com arredondamento para cima ao centavo (ADR-005):
   * ⌈centavosUsd × micro ÷ 1 000 000⌉. Valores em real passam sem mudança.
   */
  converterParaReais(valor: Dinheiro): Dinheiro {
    if (valor.moeda === 'BRL') return valor;
    return Dinheiro.deCentavos(dividirArredondandoParaCima(valor.centavos * this.micro, MICRO));
  }

  /** Converte reais para dólar arredondando para baixo (teto de compra, `maxPrice`). */
  converterReaisParaDolar(valor: Dinheiro): Dinheiro {
    if (valor.moeda === 'USD') return valor;
    return Dinheiro.deCentavos(
      dividirArredondandoParaBaixo(valor.centavos * MICRO, this.micro),
      'USD',
    );
  }

  private static lerData(data: string): Date | null {
    if (!FORMATO_DATA.test(data)) return null;
    const dia = new Date(`${data}T00:00:00.000Z`);
    return Number.isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== data ? null : dia;
  }
}

function dividirArredondandoParaCima(dividendo: bigint, divisor: bigint): bigint {
  const quociente = dividendo / divisor;
  return dividendo % divisor > 0n ? quociente + 1n : quociente;
}

function dividirArredondandoParaBaixo(dividendo: bigint, divisor: bigint): bigint {
  const quociente = dividendo / divisor;
  return dividendo % divisor < 0n ? quociente - 1n : quociente;
}
