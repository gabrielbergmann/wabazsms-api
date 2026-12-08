export const OPCOES_INTEGRACOES = Symbol('OPCOES_INTEGRACOES');

/** Variáveis `API_*` e `WEBHOOKS_*` da spec 009 (seção Variáveis de ambiente). */
export interface OpcoesIntegracoes {
  chavesMaximoPorOrganizacao: number;
  /** Autenticações recusadas por IP e por minuto antes do 429 (RF10). */
  falhasAutenticacaoPorMinuto: number;
  webhooksMaximoPorOrganizacao: number;
  webhooksTempoLimiteMs: number;
  /** Tentativas por ciclo de entrega (RF23, padrão 8). */
  webhooksTentativas: number;
  webhooksAtrasoInicialMs: number;
  webhooksFalhasParaDesativar: number;
  webhooksRetencaoDias: number;
  /** Entregas simultâneas por processo (`WEBHOOKS_CONCORRENCIA`). */
  webhooksConcorrencia: number;
  /** Produção: URL de webhook só `https:` (RF18). */
  exigirHttps: boolean;
  /** `WEBHOOKS_PERMITIR_REDE_PRIVADA` (proibido em produção pelo esquema do ambiente). */
  redePrivadaPermitida: boolean;
}
