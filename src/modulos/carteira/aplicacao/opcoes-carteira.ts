export const OPCOES_CARTEIRA = Symbol('OPCOES_CARTEIRA');

/** Configuração da carteira (variáveis `TERMOS_*` e `CARTEIRA_*` da spec 004). */
export interface OpcoesCarteira {
  termosVersaoAtual: string;
  termosUrl: string;
  /** Máximo de linhas do CSV do extrato (RF15). */
  exportacaoMaximoLinhas: number;
}
