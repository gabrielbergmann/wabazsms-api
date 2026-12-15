import { SetMetadata } from '@nestjs/common';

export const METADADO_LIMITE = 'wabazsms:limite';

/**
 * Políticas do DP-22 (RF21): `autenticacao` por IP, `financeiro` por organização,
 * `apiPublica` por chave de API, `meta` (spec 007, RNF06) por organização, `landingImagens`
 * (spec 008, RNF05) por organização, `landingPublica` (spec 008) por IP e `plataforma`
 * (spec 010, RNF03) por usuário e `extensao` (spec 012, RF16) por sessão. Sem o
 * identificador, conta pelo IP. A `landingPublica` é aplicada pelo middleware do host das
 * landings, que roda fora das rotas `/v1` (o interceptor global não o alcança).
 */
export type PoliticaLimite =
  | 'autenticacao'
  | 'financeiro'
  | 'apiPublica'
  | 'meta'
  | 'landingImagens'
  | 'landingPublica'
  | 'plataforma'
  | 'extensao';

export const LimitarRequisicoes = (politica: PoliticaLimite): MethodDecorator & ClassDecorator =>
  SetMetadata(METADADO_LIMITE, politica);
