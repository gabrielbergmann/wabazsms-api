export interface EntradaPrazoTentativa {
  /** Criação do pedido: início da janela. */
  criadoEm: Date;
  janelaExpiraEm: Date;
  tentativasMaximas: number;
  /** Ordem da tentativa (1, 2, 3). */
  ordem: number;
  /** Quando a tentativa recebeu o número. */
  inicio: Date;
  /** Até quando o fornecedor mantém o número. */
  prazoMaximoProvedorEm: Date;
}

function menor(...datas: Date[]): Date {
  return new Date(Math.min(...datas.map((data) => data.getTime())));
}

/**
 * Prazo de cada tentativa (RF13, ADR-004; DP-02): a janela é dividida igualmente entre as
 * tentativas; o prazo é `min(início + janela ÷ tentativas, fim da janela, prazo do fornecedor)`.
 * A última tentativa possível vai até `min(fim da janela, prazo do fornecedor)`.
 */
export const CalculadoraPrazos = {
  prazoTentativa(entrada: EntradaPrazoTentativa): Date {
    const limite = menor(entrada.janelaExpiraEm, entrada.prazoMaximoProvedorEm);
    if (entrada.ordem >= entrada.tentativasMaximas) return limite;
    const janelaMs = entrada.janelaExpiraEm.getTime() - entrada.criadoEm.getTime();
    const fatiaMs = Math.floor(janelaMs / entrada.tentativasMaximas);
    return menor(new Date(entrada.inicio.getTime() + fatiaMs), limite);
  },

  /** Até onde a tentativa atual pode ir quando não há troca possível (RF15). */
  limiteDaTentativa(janelaExpiraEm: Date, prazoMaximoProvedorEm: Date): Date {
    return menor(janelaExpiraEm, prazoMaximoProvedorEm);
  },
};
