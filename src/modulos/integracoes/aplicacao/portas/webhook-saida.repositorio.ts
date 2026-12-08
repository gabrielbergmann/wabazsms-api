import type { TipoEventoWebhook } from '../../dominio/tipo-evento-webhook';
import type { WebhookSaida } from '../../dominio/webhook-saida.entidade';

export const WEBHOOK_SAIDA_REPOSITORIO = Symbol('WEBHOOK_SAIDA_REPOSITORIO');

export interface WebhookSaidaRepositorio {
  inserir(webhook: WebhookSaida): Promise<void>;
  salvar(webhook: WebhookSaida): Promise<void>;
  buscarPorId(id: string): Promise<WebhookSaida | null>;
  /** `SELECT ... FOR UPDATE` na transação corrente. */
  bloquearPorId(id: string): Promise<WebhookSaida | null>;
  /** Trava a organização para contar e inserir sem corrida (limite do RF19). */
  contarComBloqueio(organizacaoId: string): Promise<number>;
  /** Webhooks da organização, mais antigos primeiro. */
  listar(organizacaoId: string): Promise<WebhookSaida[]>;
  /** Ativos e inscritos no evento (RF20). */
  inscritosAtivos(organizacaoId: string, tipo: TipoEventoWebhook): Promise<WebhookSaida[]>;
  /** Remove o webhook; entregas e tentativas vão junto (cascade). */
  remover(id: string): Promise<void>;
}
