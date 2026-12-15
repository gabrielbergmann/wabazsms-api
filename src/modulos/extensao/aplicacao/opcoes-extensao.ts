export const OPCOES_EXTENSAO = Symbol('OPCOES_EXTENSAO');

export interface OpcoesExtensao {
  /** `EXTENSAO_IDS`: vazio desliga o recurso (RF02). */
  idsAceitos: readonly string[];
}
