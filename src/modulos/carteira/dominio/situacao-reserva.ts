import type { Lancamento } from './lancamento.entidade';

/** Situação da reserva de uma referência, derivada dos lançamentos dela (ADR-003 da spec 004). */
export type SituacaoReserva =
  | { estado: 'INEXISTENTE' }
  | { estado: 'ABERTA'; reserva: Lancamento }
  | { estado: 'CAPTURADA'; reserva: Lancamento; captura: Lancamento }
  | { estado: 'LIBERADA'; reserva: Lancamento; liberacao: Lancamento };

export function situacaoDaReserva(lancamentos: readonly Lancamento[]): SituacaoReserva {
  const doTipo = (tipo: Lancamento['tipo']): Lancamento | undefined =>
    lancamentos.find((lancamento) => lancamento.tipo === tipo);
  const reserva = doTipo('RESERVA');
  if (reserva === undefined) return { estado: 'INEXISTENTE' };
  const captura = doTipo('CAPTURA');
  if (captura !== undefined) return { estado: 'CAPTURADA', reserva, captura };
  const liberacao = doTipo('LIBERACAO');
  if (liberacao !== undefined) return { estado: 'LIBERADA', reserva, liberacao };
  return { estado: 'ABERTA', reserva };
}
