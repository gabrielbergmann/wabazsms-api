import type { CodigoProvedor } from './codigo-provedor';

/** Categoria interna de falha do fornecedor (nenhum código do fornecedor sai do adaptador). */
export const CATEGORIAS_ERRO_PROVEDOR = [
  'SEM_NUMERO',
  'SEM_SALDO',
  'CREDENCIAL_INVALIDA',
  'LIMITE',
  'INDISPONIVEL',
  'RESPOSTA_DESCONHECIDA',
] as const;

export type CategoriaErroProvedor = (typeof CATEGORIAS_ERRO_PROVEDOR)[number];

const TEMPORARIAS: ReadonlySet<CategoriaErroProvedor> = new Set([
  'SEM_NUMERO',
  'LIMITE',
  'INDISPONIVEL',
]);

export interface DadosErroProvedor {
  provedor: CodigoProvedor;
  operacao: string;
  categoria: CategoriaErroProvedor;
  /** Detalhe técnico para o log (código de erro do fornecedor, status HTTP). Nunca credencial. */
  detalhe?: string;
  /** A chamada estourou o tempo limite sem resposta (ADR-003: compra vira `INCERTA`). */
  tempoEsgotado?: boolean;
}

/**
 * Falha numa chamada ao fornecedor, já traduzida pelo adaptador. Não é `ErroDominio`: quem
 * chama decide se vira falha da tentativa, retirada do provedor ou erro para o cliente.
 */
export class ErroProvedor extends Error {
  override readonly name = 'ErroProvedor';
  readonly provedor: CodigoProvedor;
  readonly operacao: string;
  readonly categoria: CategoriaErroProvedor;
  readonly detalhe: string;
  readonly tempoEsgotado: boolean;

  constructor(dados: DadosErroProvedor) {
    super(`${dados.provedor} ${dados.operacao}: ${dados.categoria}`);
    this.provedor = dados.provedor;
    this.operacao = dados.operacao;
    this.categoria = dados.categoria;
    this.detalhe = dados.detalhe ?? '';
    this.tempoEsgotado = dados.tempoEsgotado ?? false;
  }

  /** Tentar de novo mais tarde pode dar certo (sem número, limite, indisponível). */
  get temporario(): boolean {
    return TEMPORARIAS.has(this.categoria);
  }
}
