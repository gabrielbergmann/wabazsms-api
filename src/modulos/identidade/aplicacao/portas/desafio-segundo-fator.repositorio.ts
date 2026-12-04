export const DESAFIO_SEGUNDO_FATOR_REPOSITORIO = Symbol('DESAFIO_SEGUNDO_FATOR_REPOSITORIO');

export interface DesafioSegundoFator {
  usuarioId: string;
  /** Caminho do app para onde ir depois do segundo fator (login com Google). */
  retorno: string | null;
  erros: number;
}

/** Desafio de 2FA no login: `login:desafio:<hash>`, 300 s, até 5 erros (ADR-004 da spec 002). */
export interface DesafioSegundoFatorRepositorio {
  criar(hashToken: string, desafio: DesafioSegundoFator, segundosDeVida: number): Promise<void>;
  buscar(hashToken: string): Promise<DesafioSegundoFator | null>;
  /** Soma um erro e devolve o total (mantém o tempo de vida). */
  registrarErro(hashToken: string): Promise<number>;
  remover(hashToken: string, usuarioId: string): Promise<void>;
  removerTodosDoUsuario(usuarioId: string): Promise<void>;
}
