import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { PermissaoOrganizacao } from '../../dominio/permissoes';
import { LimitarRequisicoes } from '../limites/limitar-requisicoes.decorator';
import { ESQUEMA_SEGURANCA_EXTENSAO } from '../openapi';
import { METADADO_PERMISSOES } from './exige-permissao.decorator';
import { DefinirPoliticaAcesso } from './politica-acesso.decorator';

/**
 * Rota da extensão de navegador (spec 012, RF06): só o Bearer de uma sessão `EXTENSAO`, nunca
 * o cookie do app, com o limite `extensao` por sessão. As permissões listadas são conferidas
 * pela `PermissaoGuarda`, como nas rotas do app.
 */
export function AcessoExtensao(
  ...permissoes: PermissaoOrganizacao[]
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    DefinirPoliticaAcesso('EXTENSAO'),
    ...(permissoes.length === 0 ? [] : [SetMetadata(METADADO_PERMISSOES, permissoes)]),
    LimitarRequisicoes('extensao'),
    ApiBearerAuth(ESQUEMA_SEGURANCA_EXTENSAO),
  );
}
