export const AGENDADOR_META = Symbol('AGENDADOR_META');

/** Jobs das filas `meta-sincronizacao`, `meta-ativacao` e `meta-webhooks`. */
export interface AgendadorMetaPorta {
  /**
   * Pedidos iguais à espera ou rodando viram um só. `ativacaoId` (número recém-registrado, RF17a)
   * garante uma rodada própria: a que já estiver em curso pode ter lido a WABA antes do registro.
   */
  sincronizarBm(bmId: string, ativacaoId?: string): Promise<void>;
  /** Próximo passo da ativação; `atrasoMs` na repetição com espera crescente (RF21). */
  avancarAtivacao(ativacaoId: string, etapa: string, atrasoMs?: number): Promise<void>;
  processarWebhook(resumo: string, corpo: unknown): Promise<void>;
}
