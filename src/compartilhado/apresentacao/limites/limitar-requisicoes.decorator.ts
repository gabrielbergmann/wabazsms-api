import { SetMetadata } from '@nestjs/common';

export const METADADO_LIMITE = 'wabazsms:limite';

/**
 * Políticas do DP-22 (RF21): `autenticacao` por IP, `financeiro` por organização,
 * `apiPublica` por chave de API. Sem o identificador, conta pelo IP.
 */
export type PoliticaLimite = 'autenticacao' | 'financeiro' | 'apiPublica';

export const LimitarRequisicoes = (politica: PoliticaLimite): MethodDecorator & ClassDecorator =>
  SetMetadata(METADADO_LIMITE, politica);
