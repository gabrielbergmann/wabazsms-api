import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiCookieAuth } from '@nestjs/swagger';
import { escopoDaPermissao, type Permissao } from '../../dominio/permissoes';
import { DefinirPoliticaAcesso } from './politica-acesso.decorator';

export const METADADO_PERMISSOES = 'wabazsms:permissoes';

/** Erro de programação: a rota mistura permissões da organização e da plataforma. */
export class ErroDeclaracaoPermissao extends Error {
  override readonly name = 'ErroDeclaracaoPermissao';
}

/**
 * Exige sessão e **todas** as permissões listadas (spec 003, RF02 a RF05). As permissões
 * precisam ter o mesmo escopo: misturar `plataforma:*` com as da organização falha na
 * importação do controlador, isto é, na subida da API. Quem confere é a `PermissaoGuarda`.
 */
export function ExigePermissao(
  ...permissoes: [Permissao, ...Permissao[]]
): MethodDecorator & ClassDecorator {
  const escopos = new Set(permissoes.map(escopoDaPermissao));
  if (escopos.size > 1) {
    throw new ErroDeclaracaoPermissao(`@ExigePermissao mistura escopos: ${permissoes.join(', ')}`);
  }
  return applyDecorators(
    DefinirPoliticaAcesso('PERMISSAO'),
    SetMetadata(METADADO_PERMISSOES, permissoes),
    ApiCookieAuth(),
  );
}
