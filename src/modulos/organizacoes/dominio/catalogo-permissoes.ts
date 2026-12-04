import {
  type EscopoPermissao,
  escopoDaPermissao,
  PERMISSOES,
  type Permissao,
} from '../../../compartilhado/dominio/permissoes';
import type { PerfilMembro } from './membro.entidade';

export type PerfilPlataforma = 'SUPER_ADMIN' | 'SUPORTE';
type Perfil = PerfilMembro | PerfilPlataforma;

export interface DefinicaoPermissao {
  escopo: EscopoPermissao;
  perfis: readonly Perfil[];
  /** Exige 2FA ativa e sessão que passou pelo segundo fator (RF05, ADR-002). */
  exigeSegundoFator: boolean;
}

const A = 'ADMIN';
const O = 'OPERADOR';
const F = 'FINANCEIRO';
const SA = 'SUPER_ADMIN';
const SU = 'SUPORTE';

/**
 * Catálogo de permissões (spec 003, RF01; matriz do PRD, DP-08). Fonte única: rotas declaram
 * permissão, nunca perfil, e a `SessaoAtual` devolve as permissões utilizáveis.
 */
export const CATALOGO_PERMISSOES: Readonly<Record<Permissao, DefinicaoPermissao>> = {
  'organizacao:ler': { escopo: 'ORGANIZACAO', perfis: [A, O, F], exigeSegundoFator: false },
  'organizacao:editar': { escopo: 'ORGANIZACAO', perfis: [A], exigeSegundoFator: true },
  'equipe:gerenciar': { escopo: 'ORGANIZACAO', perfis: [A], exigeSegundoFator: true },
  'pedidos:criar': { escopo: 'ORGANIZACAO', perfis: [A, O], exigeSegundoFator: false },
  'pedidos:ler': { escopo: 'ORGANIZACAO', perfis: [A, O, F], exigeSegundoFator: false },
  'carteira:ler-saldo': { escopo: 'ORGANIZACAO', perfis: [A, O, F], exigeSegundoFator: false },
  'carteira:recarregar': { escopo: 'ORGANIZACAO', perfis: [A, F], exigeSegundoFator: false },
  'carteira:ler-extrato': { escopo: 'ORGANIZACAO', perfis: [A, F], exigeSegundoFator: false },
  'landings:gerenciar': { escopo: 'ORGANIZACAO', perfis: [A, O], exigeSegundoFator: false },
  'meta:ler': { escopo: 'ORGANIZACAO', perfis: [A, O], exigeSegundoFator: false },
  'meta:gerenciar': { escopo: 'ORGANIZACAO', perfis: [A], exigeSegundoFator: true },
  'integracoes:gerenciar': { escopo: 'ORGANIZACAO', perfis: [A], exigeSegundoFator: true },
  'plataforma:ler': { escopo: 'PLATAFORMA', perfis: [SA, SU], exigeSegundoFator: true },
  'plataforma:configurar': { escopo: 'PLATAFORMA', perfis: [SA], exigeSegundoFator: true },
  'plataforma:financeiro': { escopo: 'PLATAFORMA', perfis: [SA], exigeSegundoFator: true },
  'plataforma:moderar': { escopo: 'PLATAFORMA', perfis: [SA], exigeSegundoFator: true },
};

/** Situação de segundo fator do usuário e da sessão (RF05). */
export interface SegundoFator {
  doisFatoresAtivo: boolean;
  segundoFatorVerificado: boolean;
}

export const ehSegundoFatorCumprido = (fator: SegundoFator): boolean =>
  fator.doisFatoresAtivo && fator.segundoFatorVerificado;

/** Motivo de recusa de uma permissão; `null` quando a permissão pode ser usada. */
export type RecusaPermissao = 'ACESSO_NEGADO' | 'ACESSO_SEGUNDO_FATOR_OBRIGATORIO';

/**
 * Confere se o perfil tem a permissão e, quando ela exige, se o segundo fator foi cumprido.
 * O perfil da organização só vale para permissões da organização, e o da plataforma só para as
 * da plataforma.
 */
export function avaliarPermissao(
  permissao: Permissao,
  perfil: Perfil | null,
  fator: SegundoFator,
): RecusaPermissao | null {
  const definicao = CATALOGO_PERMISSOES[permissao];
  if (perfil === null || !definicao.perfis.includes(perfil)) return 'ACESSO_NEGADO';
  if (definicao.exigeSegundoFator && !ehSegundoFatorCumprido(fator)) {
    return 'ACESSO_SEGUNDO_FATOR_OBRIGATORIO';
  }
  return null;
}

/** Permissões que o perfil tem, num escopo, na ordem do catálogo. */
function permissoesDoPerfil(perfil: Perfil, escopo: EscopoPermissao): Permissao[] {
  return PERMISSOES.filter(
    (permissao) =>
      escopoDaPermissao(permissao) === escopo &&
      CATALOGO_PERMISSOES[permissao].perfis.includes(perfil),
  );
}

export interface AcessoCalculado {
  /** Só as utilizáveis agora (com o segundo fator atual). */
  permissoes: Permissao[];
  /** O perfil tem permissões que só ficam utilizáveis com 2FA ativa e verificada. */
  exigeSegundoFator: boolean;
}

/** Permissões utilizáveis de um perfil num escopo (RF06). */
export function calcularAcesso(perfil: Perfil | null, fator: SegundoFator): AcessoCalculado {
  if (perfil === null) return { permissoes: [], exigeSegundoFator: false };
  const escopo: EscopoPermissao =
    perfil === 'SUPER_ADMIN' || perfil === 'SUPORTE' ? 'PLATAFORMA' : 'ORGANIZACAO';
  const todas = permissoesDoPerfil(perfil, escopo);
  const permissoes = todas.filter(
    (permissao) => avaliarPermissao(permissao, perfil, fator) === null,
  );
  return { permissoes, exigeSegundoFator: permissoes.length < todas.length };
}
