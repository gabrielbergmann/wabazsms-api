import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { DefinirPoliticaAcesso } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { ESQUEMA_SEGURANCA_CHAVE_API } from '../../../compartilhado/apresentacao/openapi';
import { GuardaChaveApi } from './guarda-chave-api';

/**
 * Rota da API pública (ADR-001): só chave de API (nunca cookie, RF12), guarda própria, limite
 * `apiPublica` por chave (RF10) e `security: [{ chaveApi: [] }]` no OpenAPI (RF29). Os escopos
 * vêm de `@EscoposChaveApi(...)`.
 */
export const AutenticacaoChaveApi = (): MethodDecorator & ClassDecorator =>
  applyDecorators(
    DefinirPoliticaAcesso('CHAVE_API'),
    UseGuards(GuardaChaveApi),
    LimitarRequisicoes('apiPublica'),
    ApiBearerAuth(ESQUEMA_SEGURANCA_CHAVE_API),
  );
