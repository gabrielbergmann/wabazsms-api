export const AGENDADOR_META = Symbol('AGENDADOR_META');

/** Jobs das filas `meta-sincronizacao`, `meta-ativacao` e `meta-webhooks`. */
export interface AgendadorMetaPorta {
  sincronizarBm(bmId: string): Promise<void>;
  /** Próximo passo da ativação; `atrasoMs` na repetição com espera crescente (RF21). */
  avancarAtivacao(ativacaoId: string, etapa: string, atrasoMs?: number): Promise<void>;
  processarWebhook(resumo: string, corpo: unknown): Promise<void>;
}
