import type { ChaveApi } from '../../dominio/chave-api.entidade';

export const CHAVE_API_REPOSITORIO = Symbol('CHAVE_API_REPOSITORIO');

export interface ChaveApiRepositorio {
  inserir(chave: ChaveApi): Promise<void>;
  /** Grava a revogação. */
  salvar(chave: ChaveApi): Promise<void>;
  buscarPorPrefixo(prefixo: string): Promise<ChaveApi | null>;
  /** `SELECT ... FOR UPDATE` na transação corrente. */
  bloquearPorId(id: string): Promise<ChaveApi | null>;
  /** Trava a organização para contar e inserir sem corrida (limite do RF04). */
  contarAtivasComBloqueio(organizacaoId: string): Promise<number>;
  /** Todas as chaves da organização, mais recentes primeiro (revogadas ficam para auditoria). */
  listar(organizacaoId: string): Promise<ChaveApi[]>;
  /**
   * RF11: grava o uso só se o último for anterior a `usadoAntesDe` (ou nunca houve), numa
   * única atualização condicional: requisições simultâneas gravam uma vez.
   */
  registrarUso(chaveId: string, agora: Date, ip: string, usadoAntesDe: Date): Promise<void>;
}
