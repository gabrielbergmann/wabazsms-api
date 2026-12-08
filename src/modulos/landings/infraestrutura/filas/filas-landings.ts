/** Fila e tarefas do módulo landings (spec 008, Tarefas em segundo plano). `jobId` sem `:`. */
export const FILA_LANDINGS = 'landings';

export const TAREFA_RETIRAR_LANDING = 'retirar-landing';
export const TAREFA_AVISAR_VENCIMENTO = 'avisar-vencimento-landing';
export const TAREFA_VARRER_LANDINGS = 'landings-varredura';
export const TAREFA_LIMPAR_LANDINGS = 'landings-limpeza';

export const OPCOES_FILAS_LANDINGS = Symbol('OPCOES_FILAS_LANDINGS');

export interface OpcoesFilasLandings {
  varreduraMs: number;
}
