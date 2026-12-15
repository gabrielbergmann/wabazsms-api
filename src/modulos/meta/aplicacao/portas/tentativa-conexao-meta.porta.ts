export const TENTATIVA_CONEXAO_META = Symbol('TENTATIVA_CONEXAO_META');

/** Quem começou o login da Meta: só essa pessoa, nessa organização, pode concluí-lo. */
export interface TentativaConexaoMeta {
  organizacaoId: string;
  usuarioId: string;
}

/** `state` do login da Meta (RF03): aleatório, com validade e de uso único. */
export interface TentativaConexaoMetaPorta {
  criar(tentativa: TentativaConexaoMeta, validadeSegundos: number): Promise<string>;
  /** Lê e apaga; `null` se não existe, venceu ou já foi usado. */
  consumir(estado: string): Promise<TentativaConexaoMeta | null>;
}
