import { SetMetadata } from '@nestjs/common';

export const METADADO_IDEMPOTENTE = 'wabazsms:idempotente';
export const CABECALHO_IDEMPOTENCIA = 'Idempotency-Key';
export const CABECALHO_REPETIDA = 'Idempotent-Replayed';

/** `OBRIGATORIA` recusa a requisição sem chave; `OPCIONAL` só age quando a chave vem. */
export type ModoIdempotencia = 'OBRIGATORIA' | 'OPCIONAL';

/** Metadado gravado pelo decorator e lido pelo interceptor. */
export interface ConfiguracaoIdempotencia {
  modo: ModoIdempotencia;
  /** Parâmetro da rota com a organização que escopa a chave (spec 010, ADR-005). */
  escopoParametro?: string;
}

export interface OpcoesIdempotente {
  opcional?: boolean;
  /**
   * Nome do parâmetro da rota (UUID) que escopa a chave, no lugar da organização do contexto.
   * Usado pelas rotas de dinheiro da plataforma, que não têm organização ativa (spec 010).
   */
  escopoParametro?: string;
}

/**
 * Marca a rota como idempotente (RF17 a RF20): exige `Idempotency-Key` (UUID) e devolve a
 * resposta guardada quando a mesma requisição se repete. Obrigatório em rota que movimenta
 * dinheiro. A organização vem do contexto (sessão ou chave de API) ou, com `escopoParametro`,
 * do parâmetro da rota. Com `opcional`, a rota aceita a requisição sem a chave (ex.: novo SMS
 * da API pública, spec 009).
 */
export const Idempotente = (opcoes: OpcoesIdempotente = {}): MethodDecorator & ClassDecorator =>
  SetMetadata<string, ConfiguracaoIdempotencia>(METADADO_IDEMPOTENTE, {
    modo: opcoes.opcional === true ? 'OPCIONAL' : 'OBRIGATORIA',
    ...(opcoes.escopoParametro === undefined ? {} : { escopoParametro: opcoes.escopoParametro }),
  });
