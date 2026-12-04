/** Filas e tarefas do módulo provedores (spec 005, seção Filas). `jobId` nunca leva `:`. */
export const FILA_PROVEDORES_OFERTAS = 'provedores-ofertas';
export const FILA_PROVEDORES_SALDO = 'provedores-saldo';
export const FILA_PROVEDORES_CONSULTA = 'provedores-consulta';
export const FILA_PROVEDORES_MANUTENCAO = 'provedores-manutencao';

export const TAREFA_ATUALIZAR_OFERTAS = 'atualizar-ofertas';
export const TAREFA_ATUALIZAR_SALDOS = 'atualizar-saldos';
export const TAREFA_CONSULTAR_TENTATIVA = 'consultar-tentativa';
export const TAREFA_CANCELAR_TENTATIVA = 'cancelar-tentativa';
export const TAREFA_CONCLUIR_TENTATIVA = 'concluir-tentativa';
export const TAREFA_VARRER_TENTATIVAS = 'varrer-tentativas';
export const TAREFA_LIMPAR_CODIGOS = 'limpar-codigos';

export const OPCOES_FILAS_PROVEDORES = Symbol('OPCOES_FILAS_PROVEDORES');

export interface OpcoesFilasProvedores {
  ofertasIntervaloSegundos: number;
  saldoIntervaloSegundos: number;
}
