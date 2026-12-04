import type { Sessao } from '../../dominio/sessao.entidade';

export const SESSAO_REPOSITORIO = Symbol('SESSAO_REPOSITORIO');

/** Sessões no Redis: `sessao:<hash>` e o índice `usuario:<id>:sessoes` (ADR-001 da spec 002). */
export interface SessaoRepositorio {
  /** Grava (ou regrava) a sessão com o tempo de vida informado e a põe no índice do usuário. */
  salvar(sessao: Sessao, segundosDeVida: number): Promise<void>;
  buscarPorHash(hashToken: string): Promise<Sessao | null>;
  listarDoUsuario(usuarioId: string): Promise<Sessao[]>;
  remover(sessao: Pick<Sessao, 'hashToken' | 'usuarioId'>): Promise<void>;
  /** Apaga todas as sessões do usuário; devolve quantas existiam. */
  removerTodasDoUsuario(usuarioId: string): Promise<number>;
}
