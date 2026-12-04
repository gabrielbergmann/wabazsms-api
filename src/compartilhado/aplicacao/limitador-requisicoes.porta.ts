export const LIMITADOR_REQUISICOES = Symbol('LIMITADOR_REQUISICOES');

export interface ResultadoLimite {
  permitido: boolean;
  restante: number;
  reiniciaEmSegundos: number;
}

/** Contador de requisições por janela fixa (RNF-06, DP-22). */
export interface LimitadorRequisicoes {
  consumir(chave: string, limite: number, janelaSegundos: number): Promise<ResultadoLimite>;
}
