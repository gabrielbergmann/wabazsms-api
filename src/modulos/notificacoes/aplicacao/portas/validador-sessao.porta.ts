export const VALIDADOR_SESSAO = Symbol('VALIDADOR_SESSAO');

/** Motivo de encerramento do fluxo SSE (RF31), ou `VALIDA`. */
export type SituacaoFluxo = 'VALIDA' | 'SESSAO' | 'MEMBRO' | 'ORGANIZACAO_TROCADA';

/** Revalida a conexão SSE a cada batimento, pelos módulos identidade e organizacoes. */
export interface ValidadorSessaoPorta {
  situacao(entrada: {
    tokenSessao: string;
    usuarioId: string;
    organizacaoId: string;
  }): Promise<SituacaoFluxo>;
}
