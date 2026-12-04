export const GERENCIADOR_TRANSACAO = Symbol('GERENCIADOR_TRANSACAO');

/**
 * Unidade de trabalho no banco. Chamadas aninhadas participam da transação externa; os
 * repositórios usam automaticamente o cliente da transação corrente.
 */
export interface GerenciadorTransacao {
  emTransacao<T>(operacao: () => Promise<T>): Promise<T>;
  /**
   * Agenda uma ação para depois do commit da transação corrente (ou executa já, se não houver
   * transação). Em rollback a ação é descartada. Use para publicar eventos e enfileirar jobs.
   * Com `chave`, uma ação pendente com a mesma chave na transação é substituída (vale a última,
   * no lugar da primeira): ex. um só `carteira.atualizada` por carteira e transação (spec 004).
   */
  aposConfirmar(acao: () => void | Promise<void>, chave?: string): void;
}
