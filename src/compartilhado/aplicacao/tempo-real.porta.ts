import type { Observable } from 'rxjs';

export const PUBLICADOR_TEMPO_REAL = Symbol('PUBLICADOR_TEMPO_REAL');
export const ASSINANTE_TEMPO_REAL = Symbol('ASSINANTE_TEMPO_REAL');

/**
 * Evento enviado ao app por SSE (`GET /v1/eventos`). `tipo` segue o contrato
 * (`pedido.atualizado`, `carteira.atualizada`, `notificacao.criada`, `meta.bm_sincronizada`) e
 * `dados` traz pelo menos o `id` do recurso. Nunca coloque segredo ou código recebido aqui.
 */
export interface EventoTempoReal {
  id: string;
  tipo: string;
  dados: { id: string } & Record<string, unknown>;
}

export interface PublicadorTempoReal {
  publicar(organizacaoId: string, evento: Omit<EventoTempoReal, 'id'>): Promise<void>;
}

export interface AssinanteTempoReal {
  /** Fluxo dos eventos da organização em qualquer instância da API. Cancelar a inscrição libera. */
  assinar(organizacaoId: string): Observable<EventoTempoReal>;
}
