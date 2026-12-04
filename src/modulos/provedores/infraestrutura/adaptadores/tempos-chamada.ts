/** Tempos limite das chamadas aos fornecedores (spec 005: 8 s em geral, 5 s na compra). */
export interface TemposChamada {
  timeoutMs: number;
  compraTimeoutMs: number;
}
