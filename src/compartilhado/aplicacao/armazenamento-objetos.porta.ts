export const ARMAZENAMENTO_OBJETOS = Symbol('ARMAZENAMENTO_OBJETOS');

export interface ObjetoArmazenado {
  conteudo: Buffer;
  tipoConteudo: string;
}

/**
 * Armazenamento S3 compatível (DP-13). A chave do objeto é sempre gerada pela API (nunca o
 * nome enviado pelo usuário).
 */
export interface ArmazenamentoObjetos {
  gravar(chave: string, objeto: ObjetoArmazenado): Promise<void>;
  ler(chave: string): Promise<ObjetoArmazenado | null>;
  remover(chave: string): Promise<void>;
}
