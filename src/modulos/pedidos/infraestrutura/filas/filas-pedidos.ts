/** Filas e tarefas do módulo pedidos (spec 006, seção Filas). `jobId` nunca leva `:`. */
export const FILA_PEDIDOS_CICLO = 'pedidos-ciclo';
export const FILA_PEDIDOS_MANUTENCAO = 'pedidos-manutencao';

export const TAREFA_FIM_TENTATIVA = 'fim-tentativa';
export const TAREFA_EXPIRAR_PEDIDO = 'expirar-pedido';
export const TAREFA_VARRER_PEDIDOS = 'varrer-pedidos';
export const TAREFA_LIMPAR_CODIGOS_PEDIDOS = 'limpar-codigos';

export const OPCOES_FILAS_PEDIDOS = Symbol('OPCOES_FILAS_PEDIDOS');

export interface OpcoesFilasPedidos {
  varreduraIntervaloSegundos: number;
}
