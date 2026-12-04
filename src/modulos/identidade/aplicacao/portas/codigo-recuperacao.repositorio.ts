export const CODIGO_RECUPERACAO_REPOSITORIO = Symbol('CODIGO_RECUPERACAO_REPOSITORIO');

export interface CodigoRecuperacaoGuardado {
  id: string;
  hash: string;
}

export interface NovoCodigoRecuperacao {
  id: string;
  hash: string;
}

export interface CodigoRecuperacaoRepositorio {
  /** Apaga os códigos anteriores e grava os novos (só hashes). */
  substituir(
    usuarioId: string,
    codigos: readonly NovoCodigoRecuperacao[],
    agora: Date,
  ): Promise<void>;
  listarNaoUsados(usuarioId: string): Promise<CodigoRecuperacaoGuardado[]>;
  /** Marca como usado só se ainda não foi; devolve `false` se outro uso chegou antes. */
  marcarUsado(id: string, agora: Date): Promise<boolean>;
  removerDoUsuario(usuarioId: string): Promise<void>;
}
