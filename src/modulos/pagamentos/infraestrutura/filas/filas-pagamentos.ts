/** Fila e tarefas da conciliação de recargas (spec 004). */
export const FILA_PAGAMENTOS_CONCILIACAO = 'pagamentos-conciliacao';
export const TAREFA_CONCILIAR_RECARGA = 'conciliar-recarga';
export const TAREFA_RECUPERAR_COBRANCA = 'recuperar-cobranca';
export const TAREFA_VARRER_RECARGAS = 'varrer-recargas-pendentes';

export const OPCOES_FILAS_PAGAMENTOS = Symbol('OPCOES_FILAS_PAGAMENTOS');

export interface OpcoesFilasPagamentos {
  varreduraIntervaloSegundos: number;
}

/** Só letras, dígitos, `_` e `-` (o BullMQ não aceita `:` no `jobId`), até 100 caracteres. */
export function limparParaJobId(valor: string): string {
  return valor.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 100);
}
