import type { MotivoSaude } from '../../dominio/conta-meta';

export const META_GRAPH = Symbol('META_GRAPH');

export interface BmGraph {
  id: string;
  nome: string | null;
  limiteMensagens: string | null;
}

/** BM como aparece em `/me/businesses` ou no id marcado no login. */
export type BmDaConta = Pick<BmGraph, 'id' | 'nome'>;

/** WABA da própria BM ou de um cliente que a compartilhou com ela. */
export type OrigemWaba = 'PROPRIA' | 'CLIENTE';

/** Resposta do `debug_token`. */
export interface TokenInspecionado {
  /** O token vale e é do app da Cronn. */
  valido: boolean;
  expira: boolean;
  /** Permissão → ids liberados; `null` quando vale para todos os ativos, atuais e futuros. */
  permissoes: ReadonlyMap<string, readonly string[] | null>;
}

export interface WabaGraph {
  id: string;
  nome: string | null;
  saude: string | null;
  motivosSaude: readonly MotivoSaude[];
  limiteMensagens: string | null;
}

export interface NumeroGraph {
  metaNumeroId: string;
  numeroExibicao: string;
  nomeVerificado: string | null;
  statusNome: string | null;
  statusVerificacao: string | null;
  status: string | null;
  qualidade: string | null;
  plataforma: string | null;
  vazao: string | null;
  saude: string | null;
  limiteMensagens: string | null;
}

/**
 * Graph API da Meta (spec 007, tabela "Operações da MetaGraphPorta"). Toda falha vira
 * `FalhaMeta` (domínio), com o motivo da Meta sem segredos. O token nunca sai do adaptador em log.
 */
export interface MetaGraphPorta {
  /** Página do Login do Facebook para Empresas; não chama a Meta. */
  urlLogin(estado: string): string;
  trocarCodigoPorToken(codigo: string): Promise<string>;
  inspecionarToken(token: string): Promise<TokenInspecionado>;
  /** Token de usuário de longa duração (cerca de 60 dias). */
  alongarToken(token: string): Promise<string>;
  listarBms(token: string): Promise<BmDaConta[]>;
  listarWabasDaBm(token: string, metaBmId: string, origem: OrigemWaba): Promise<WabaGraph[]>;
  lerBm(token: string, metaBmId: string): Promise<BmGraph>;
  lerWaba(token: string, metaWabaId: string): Promise<WabaGraph>;
  assinarWebhooks(token: string, metaWabaId: string): Promise<void>;
  cancelarAssinaturaWebhooks(token: string, metaWabaId: string): Promise<void>;
  listarNumeros(token: string, metaWabaId: string): Promise<NumeroGraph[]>;
  adicionarNumero(
    token: string,
    metaWabaId: string,
    /** E.164 sem o `+` (`5511988427301`), como a Meta pede (ADR-023). */
    numeroCompleto: string,
    nomeExibicao: string,
  ): Promise<{ metaNumeroId: string }>;
  pedirCodigo(token: string, metaNumeroId: string): Promise<void>;
  confirmarCodigo(token: string, metaNumeroId: string, digitos: string): Promise<void>;
  registrarNumero(token: string, metaNumeroId: string, pin: string): Promise<void>;
}
