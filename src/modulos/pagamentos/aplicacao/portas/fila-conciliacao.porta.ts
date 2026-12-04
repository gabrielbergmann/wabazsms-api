export const FILA_CONCILIACAO = Symbol('FILA_CONCILIACAO');

/** Jobs da fila `pagamentos-conciliacao` (spec 004). */
export interface FilaConciliacaoPorta {
  /** `jobId` `conciliar-<referenciaGateway>-<origem>`: repetir a mesma origem não duplica. */
  conciliar(referenciaGateway: string, origem: string): Promise<void>;
  recuperarCobranca(recargaId: string, atrasoMs: number): Promise<void>;
}
