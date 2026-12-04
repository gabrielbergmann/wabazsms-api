/** Situação da cobrança no gateway, já traduzida pelo adaptador (spec 004, `GatewayPixPorta`). */
export const SITUACOES_COBRANCA = [
  'AGUARDANDO',
  'PAGA',
  'EXPIRADA',
  'CANCELADA',
  'FALHOU',
  'ESTORNADA',
  'CONTESTADA',
] as const;

export type SituacaoCobranca = (typeof SITUACOES_COBRANCA)[number];
