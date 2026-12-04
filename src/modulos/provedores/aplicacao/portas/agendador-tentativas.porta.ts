import type { MotivoEncerramento } from '../../dominio/tentativa.entidade';

export const AGENDADOR_TENTATIVAS = Symbol('AGENDADOR_TENTATIVAS');

/** Jobs por tentativa na fila `provedores-consulta` (ADR-008). */
export interface AgendadorTentativasPorta {
  /** Consulta encadeada: o job `n` agenda o `n + 1` enquanto a tentativa precisar. */
  agendarConsulta(tentativaId: string, atrasoMs: number, sequencia: number): Promise<void>;
  /** Consulta extra imediata pedida por webhook (não encadeia). */
  agendarConsultaWebhook(tentativaId: string, entrega: string): Promise<void>;
  agendarCancelamento(
    tentativaId: string,
    motivo: MotivoEncerramento,
    atrasoMs: number,
  ): Promise<void>;
  agendarConclusao(tentativaId: string, atrasoMs: number): Promise<void>;
  /** Ids das tentativas com job pendente (aguardando, atrasado ou ativo) de cada tipo. */
  tentativasComJob(tipo: 'consulta' | 'cancelamento' | 'conclusao'): Promise<Set<string>>;
}
