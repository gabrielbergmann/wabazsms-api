/** Filas e tarefas do módulo meta (spec 007, seção Filas). `jobId` nunca leva `:`. */
export const FILA_META_SINCRONIZACAO = 'meta-sincronizacao';
export const FILA_META_ATIVACAO = 'meta-ativacao';
export const FILA_META_WEBHOOKS = 'meta-webhooks';

export const TAREFA_SINCRONIZAR_BM = 'sincronizar-bm';
export const TAREFA_AGENDAR_SINCRONIZACOES = 'meta-sincronizacao-periodica';
export const TAREFA_AVANCAR_ATIVACAO = 'avancar-ativacao';
export const TAREFA_VARRER_ATIVACOES = 'meta-ativacao-varredura';
export const TAREFA_PROCESSAR_WEBHOOK = 'processar-webhook-meta';

export const OPCOES_FILAS_META = Symbol('OPCOES_FILAS_META');

export interface OpcoesFilasMeta {
  sincronizacaoIntervaloMs: number;
  varreduraIntervaloMs: number;
}
