export const AGENDADOR_LANDINGS = Symbol('AGENDADOR_LANDINGS');

/** Jobs atrasados da fila `landings` (BullMQ, `jobId` determinístico por vencimento). */
export interface AgendadorLandingsPorta {
  /** `retirar-landing` em `venceEm`. */
  agendarVencimento(landingId: string, venceEm: Date): Promise<void>;
  /** `avisar-vencimento-landing` em `avisarEm` para o vencimento `venceEm`. */
  agendarAviso(landingId: string, venceEm: Date, avisarEm: Date): Promise<void>;
}
