export const OPCOES_NOTIFICACOES = Symbol('OPCOES_NOTIFICACOES');

/** Configuração das notificações no app e do SSE (spec 003). */
export interface OpcoesNotificacoes {
  sseBatimentoSegundos: number;
  retencaoDias: number;
}
