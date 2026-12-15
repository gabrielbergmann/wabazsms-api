import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiCookieAuth } from '@nestjs/swagger';

export const METADADO_POLITICA_ACESSO = 'wabazsms:politica-acesso';
export const METADADO_EXIGE_CONTA_VERIFICADA = 'wabazsms:exige-conta-verificada';

/**
 * Política de acesso da rota (spec 002). A guarda global de sessão recusa com 403 a rota sem
 * política (falha fechada). `PERMISSAO` é marcada pelo `@ExigePermissao()` da spec 003, que
 * também exige sessão. `CHAVE_API` é marcada pelo `@AutenticacaoChaveApi()` da spec 009: a
 * rota aceita só a chave de API (nunca o cookie de sessão, RF12), conferida pela guarda própria.
 * `EXTENSAO` é marcada pelo `@AcessoExtensao()` da spec 012: só o Bearer da sessão da extensão.
 *
 * Os decorators ficam no compartilhado porque toda apresentação usa (a fronteira de camadas
 * não deixa um módulo importar a apresentação de outro).
 */
export type PoliticaAcesso = 'PUBLICA' | 'SESSAO' | 'PERMISSAO' | 'CHAVE_API' | 'EXTENSAO';

/** Marca a política; uso direto só por decorators de acesso (ex.: `@ExigePermissao`). */
export const DefinirPoliticaAcesso = (politica: PoliticaAcesso): MethodDecorator & ClassDecorator =>
  SetMetadata(METADADO_POLITICA_ACESSO, politica);

/** Rota aberta, sem sessão (cadastro, login, saúde, webhooks). */
export const Publica = (): MethodDecorator & ClassDecorator => DefinirPoliticaAcesso('PUBLICA');

/** Exige sessão válida, sem checar perfil na organização (rotas da própria conta). */
export const ApenasSessao = (): MethodDecorator & ClassDecorator =>
  applyDecorators(DefinirPoliticaAcesso('SESSAO'), ApiCookieAuth());

/**
 * Exige e-mail confirmado e cadastro completo (RF-AUT-06, DP-21): criar pedido, criar
 * recarga, publicar ou renovar landing. Combine com `@ApenasSessao()` ou `@ExigePermissao()`.
 */
export const ExigeContaVerificada = (): MethodDecorator & ClassDecorator =>
  SetMetadata(METADADO_EXIGE_CONTA_VERIFICADA, true);
