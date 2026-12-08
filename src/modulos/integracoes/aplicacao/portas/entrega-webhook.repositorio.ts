import type {
  EntregaWebhook,
  StatusEntregaWebhook,
  TentativaEntregaWebhook,
} from '../../dominio/entrega-webhook.entidade';
import type { TipoEventoEntrega } from '../../dominio/tipo-evento-webhook';

export const ENTREGA_WEBHOOK_REPOSITORIO = Symbol('ENTREGA_WEBHOOK_REPOSITORIO');

export interface FiltroEntregas {
  webhookId: string;
  status?: StatusEntregaWebhook;
  tipoEvento?: TipoEventoEntrega;
  pagina: number;
  tamanho: number;
}

export interface PaginaEntregas {
  itens: EntregaWebhook[];
  total: number;
}

export interface EntregaWebhookRepositorio {
  /**
   * Insere se ainda não houver entrega do mesmo evento de origem para o webhook (único
   * `webhook_id` + `evento_origem`, RF20). Devolve se inseriu.
   */
  inserirSeNova(entrega: EntregaWebhook): Promise<boolean>;
  salvar(entrega: EntregaWebhook): Promise<void>;
  buscarPorId(id: string): Promise<EntregaWebhook | null>;
  /** `SELECT ... FOR UPDATE` na transação corrente. */
  bloquearPorId(id: string): Promise<EntregaWebhook | null>;
  registrarTentativa(tentativa: TentativaEntregaWebhook): Promise<void>;
  /** Mais recentes primeiro. */
  listar(filtro: FiltroEntregas): Promise<PaginaEntregas>;
  /** Tentativas da entrega em ordem de número. */
  tentativas(entregaId: string): Promise<TentativaEntregaWebhook[]>;
  /** RNF05: apaga entregas (e tentativas, em cascata) criadas antes do limite. */
  apagarCriadasAntes(limite: Date): Promise<number>;
}
