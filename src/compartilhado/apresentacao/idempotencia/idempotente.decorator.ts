import { SetMetadata } from '@nestjs/common';

export const METADADO_IDEMPOTENTE = 'wabazsms:idempotente';
export const CABECALHO_IDEMPOTENCIA = 'Idempotency-Key';
export const CABECALHO_REPETIDA = 'Idempotent-Replayed';

/**
 * Marca a rota como idempotente (RF17 a RF20): exige `Idempotency-Key` (UUID) e devolve a
 * resposta guardada quando a mesma requisição se repete. Obrigatório em rota que movimenta
 * dinheiro. A organização vem do contexto (sessão ou chave de API).
 */
export const Idempotente = (): MethodDecorator & ClassDecorator =>
  SetMetadata(METADADO_IDEMPOTENTE, true);
