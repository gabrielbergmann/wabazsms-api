export const CHAVE_IDEMPOTENCIA_REPOSITORIO = Symbol('CHAVE_IDEMPOTENCIA_REPOSITORIO');

export type EstadoChaveIdempotencia = 'EM_PROCESSAMENTO' | 'CONCLUIDA';

export interface NovaChaveIdempotencia {
  id: string;
  organizacaoId: string;
  chave: string;
  metodo: string;
  rota: string;
  hashRequisicao: string;
  criadoEm: Date;
  travadaAte: Date;
  expiraEm: Date;
}

export interface ChaveIdempotenciaExistente {
  id: string;
  hashRequisicao: string;
  estado: EstadoChaveIdempotencia;
  statusResposta: number | null;
  corpoResposta: unknown;
}

export type ResultadoReserva =
  { tipo: 'reservada'; id: string } | { tipo: 'existente'; registro: ChaveIdempotenciaExistente };

export interface ChaveIdempotenciaRepositorio {
  /**
   * Operação atômica: grava a chave em EM_PROCESSAMENTO; se já existir, só a assume quando
   * estiver vencida, ou travada há mais tempo que o permitido com o mesmo hash. Caso
   * contrário, devolve o registro existente.
   */
  reservar(nova: NovaChaveIdempotencia, agora: Date): Promise<ResultadoReserva>;
  concluir(id: string, statusResposta: number, corpoResposta: unknown): Promise<void>;
  remover(id: string): Promise<void>;
  removerVencidas(agora: Date): Promise<number>;
}
