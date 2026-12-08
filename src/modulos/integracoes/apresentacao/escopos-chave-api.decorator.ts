import { SetMetadata } from '@nestjs/common';
import type { EscopoChaveApi } from '../dominio/escopo-chave-api';

export const METADADO_ESCOPOS_CHAVE_API = 'wabazsms:escopos-chave-api';

/**
 * Escopos que a chave precisa ter na rota (RF08). Sem o decorator, qualquer chave válida passa
 * (ex.: preços). Quem confere é a `GuardaChaveApi`.
 */
export const EscoposChaveApi = (
  ...escopos: [EscopoChaveApi, ...EscopoChaveApi[]]
): MethodDecorator & ClassDecorator => SetMetadata(METADADO_ESCOPOS_CHAVE_API, escopos);
