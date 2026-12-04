export const REGISTRADOR_AUDITORIA = Symbol('REGISTRADOR_AUDITORIA');

export type TipoAtorAuditoria = 'USUARIO' | 'CHAVE_API' | 'SISTEMA';

export interface EntradaAuditoria {
  /** `<modulo>.<acao>` em snake_case, ex.: `carteira.ajuste_manual`. */
  acao: string;
  atorTipo: TipoAtorAuditoria;
  atorId?: string;
  organizacaoId?: string;
  recursoTipo: string;
  recursoId?: string;
  ip?: string;
  rastreio?: string;
  /** Detalhes sem segredo; campos sensíveis são redigidos antes de gravar. */
  dados?: Record<string, unknown>;
}

/**
 * Trilha imutável (RF-AUD-01). Participa da transação corrente: a auditoria só existe se a
 * ação existir.
 */
export interface RegistradorAuditoria {
  registrar(entrada: EntradaAuditoria): Promise<void>;
}
