/**
 * Nomes das permissões (spec 003, ADR-001): `<area>:<acao>`. Ficam no compartilhado porque o
 * decorator `@ExigePermissao()` é usado pela apresentação de todos os módulos. Perfis e 2FA de
 * cada permissão estão no catálogo do módulo organizacoes (`catalogo-permissoes.ts`).
 */
export const PERMISSOES_ORGANIZACAO = [
  'organizacao:ler',
  'organizacao:editar',
  'equipe:gerenciar',
  'pedidos:criar',
  'pedidos:ler',
  'carteira:ler-saldo',
  'carteira:recarregar',
  'carteira:ler-extrato',
  'landings:gerenciar',
  'meta:ler',
  'meta:gerenciar',
  'integracoes:gerenciar',
] as const;

export const PERMISSOES_PLATAFORMA = [
  'plataforma:ler',
  'plataforma:configurar',
  'plataforma:financeiro',
  'plataforma:moderar',
] as const;

export type PermissaoOrganizacao = (typeof PERMISSOES_ORGANIZACAO)[number];
export type PermissaoPlataforma = (typeof PERMISSOES_PLATAFORMA)[number];
export type Permissao = PermissaoOrganizacao | PermissaoPlataforma;
export type EscopoPermissao = 'ORGANIZACAO' | 'PLATAFORMA';

export const PERMISSOES: readonly Permissao[] = [
  ...PERMISSOES_ORGANIZACAO,
  ...PERMISSOES_PLATAFORMA,
];

export function ehPermissao(valor: string): valor is Permissao {
  return (PERMISSOES as readonly string[]).includes(valor);
}

export function ehPermissaoPlataforma(permissao: Permissao): permissao is PermissaoPlataforma {
  return (PERMISSOES_PLATAFORMA as readonly string[]).includes(permissao);
}

export function ehPermissaoOrganizacao(permissao: Permissao): permissao is PermissaoOrganizacao {
  return !ehPermissaoPlataforma(permissao);
}

export function escopoDaPermissao(permissao: Permissao): EscopoPermissao {
  return ehPermissaoPlataforma(permissao) ? 'PLATAFORMA' : 'ORGANIZACAO';
}
