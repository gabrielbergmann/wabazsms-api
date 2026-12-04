export const FATOR_DOIS_FATORES_REPOSITORIO = Symbol('FATOR_DOIS_FATORES_REPOSITORIO');

export interface FatorDoisFatores {
  id: string;
  usuarioId: string;
  /** Segredo TOTP cifrado pelo `Cifrador` (contexto `totp:<usuarioId>`). */
  segredoCifrado: string;
  /** Nulo enquanto a configuração está pendente. */
  ativadoEm: Date | null;
  ultimoPassoUsado: bigint | null;
  atualizadoEm: Date;
}

export interface FatorDoisFatoresRepositorio {
  buscarPorUsuario(usuarioId: string): Promise<FatorDoisFatores | null>;
  /** Busca já com a linha bloqueada (`FOR UPDATE`) para usar dentro de transação. */
  buscarPorUsuarioComBloqueio(usuarioId: string): Promise<FatorDoisFatores | null>;
  /** Busca de vários usuários de uma vez (só os ativos), para a guarda e a sessão. */
  usuariosComFatorAtivo(usuarioIds: readonly string[]): Promise<Set<string>>;
  salvar(fator: FatorDoisFatores): Promise<void>;
  removerDoUsuario(usuarioId: string): Promise<void>;
}
