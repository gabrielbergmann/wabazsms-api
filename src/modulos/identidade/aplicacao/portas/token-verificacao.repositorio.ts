export const TOKEN_VERIFICACAO_REPOSITORIO = Symbol('TOKEN_VERIFICACAO_REPOSITORIO');

export type TipoTokenVerificacao = 'CONFIRMACAO_EMAIL' | 'REDEFINICAO_SENHA';

export interface TokenVerificacao {
  id: string;
  usuarioId: string;
  tipo: TipoTokenVerificacao;
  /** SHA-256 do token; o token em si só existe no e-mail. */
  hash: string;
  expiraEm: Date;
  usadoEm: Date | null;
  criadoEm: Date;
}

export interface TokenVerificacaoRepositorio {
  inserir(token: TokenVerificacao): Promise<void>;
  /** Busca pelo hash com a linha bloqueada (`FOR UPDATE`), dentro de transação. */
  buscarPorHashComBloqueio(
    hash: string,
    tipo: TipoTokenVerificacao,
  ): Promise<TokenVerificacao | null>;
  marcarUsado(id: string, agora: Date): Promise<void>;
  /** Invalida (marca como usados) os tokens pendentes do usuário daquele tipo. */
  invalidarPendentes(usuarioId: string, tipo: TipoTokenVerificacao, agora: Date): Promise<void>;
}
