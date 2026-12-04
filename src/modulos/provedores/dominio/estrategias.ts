import type { CodigoProvedor, Nivel } from './codigo-provedor';

/** Provedor elegível para o roteamento, montado a partir do cache de ofertas (RF06). */
export interface CandidatoRoteamento {
  codigo: CodigoProvedor;
  prioridade: number;
  disponivel: boolean;
  custoBrlCentavos: bigint;
  /** `null` quando o fornecedor não oferece a opção premium. */
  custoPremiumBrlCentavos: bigint | null;
  taxaEntregaPercentual: number;
}

/** Candidato escolhido, na ordem em que a compra deve ser tentada. */
export interface EscolhaRoteamento {
  codigo: CodigoProvedor;
  premium: boolean;
  custoBrlCentavos: bigint;
}

/** Ordena os candidatos de um nível. Lista vazia = nível indisponível. */
export interface EstrategiaRoteamento {
  ordenar(
    candidatos: readonly CandidatoRoteamento[],
    precoVendaCentavos: bigint,
  ): EscolhaRoteamento[];
}

const compararBigint = (a: bigint, b: bigint): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Bronze e Silver (RF09, RF-ROT-03 e 04): disponível mais barato; empate pela menor prioridade.
 * Nunca acima do preço de venda (RF11, ADR-004). A diferença entre os dois níveis (quantidade
 * de tentativas e troca) é do pedido (spec 006).
 */
export class EstrategiaMenorCusto implements EstrategiaRoteamento {
  ordenar(
    candidatos: readonly CandidatoRoteamento[],
    precoVendaCentavos: bigint,
  ): EscolhaRoteamento[] {
    return candidatos
      .filter(
        (candidato) => candidato.disponivel && candidato.custoBrlCentavos <= precoVendaCentavos,
      )
      .sort(
        (a, b) =>
          compararBigint(a.custoBrlCentavos, b.custoBrlCentavos) ||
          a.prioridade - b.prioridade ||
          a.codigo.localeCompare(b.codigo),
      )
      .map((candidato) => ({
        codigo: candidato.codigo,
        premium: false,
        custoBrlCentavos: candidato.custoBrlCentavos,
      }));
  }
}

/**
 * Gold (RF10, RF-ROT-05): maior taxa de entrega; empate pelo menor custo e depois prioridade.
 * Usa a opção premium quando o fornecedor oferece e ela cabe no preço; senão a comum (RF11).
 */
export class EstrategiaMaiorTaxa implements EstrategiaRoteamento {
  ordenar(
    candidatos: readonly CandidatoRoteamento[],
    precoVendaCentavos: bigint,
  ): EscolhaRoteamento[] {
    const escolhas: (EscolhaRoteamento & { taxa: number; prioridade: number })[] = [];
    for (const candidato of candidatos) {
      if (!candidato.disponivel) continue;
      const premiumCabe =
        candidato.custoPremiumBrlCentavos !== null &&
        candidato.custoPremiumBrlCentavos <= precoVendaCentavos;
      const custo = premiumCabe ? candidato.custoPremiumBrlCentavos : candidato.custoBrlCentavos;
      if (custo === null || custo > precoVendaCentavos) continue;
      escolhas.push({
        codigo: candidato.codigo,
        premium: premiumCabe,
        custoBrlCentavos: custo,
        taxa: candidato.taxaEntregaPercentual,
        prioridade: candidato.prioridade,
      });
    }
    return escolhas
      .sort(
        (a, b) =>
          b.taxa - a.taxa ||
          compararBigint(a.custoBrlCentavos, b.custoBrlCentavos) ||
          a.prioridade - b.prioridade ||
          a.codigo.localeCompare(b.codigo),
      )
      .map(({ codigo, premium, custoBrlCentavos }) => ({ codigo, premium, custoBrlCentavos }));
  }
}

const MENOR_CUSTO = new EstrategiaMenorCusto();
const MAIOR_TAXA = new EstrategiaMaiorTaxa();

/** Estratégia de cada nível (DP-02). */
export const ESTRATEGIAS_POR_NIVEL: Readonly<Record<Nivel, EstrategiaRoteamento>> = {
  BRONZE: MENOR_CUSTO,
  SILVER: MENOR_CUSTO,
  GOLD: MAIOR_TAXA,
};
