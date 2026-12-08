/** Fila e tarefas do módulo integracoes (spec 009, seção Filas). `jobId` nunca leva `:`. */
export const FILA_WEBHOOKS_ENTREGA = 'webhooks-entrega';

export const TAREFA_ENTREGAR_WEBHOOK = 'entregar-webhook';
export const TAREFA_LIMPAR_ENTREGAS = 'webhooks-limpeza';

/** Rotina diária de limpeza (RNF05): 04:00 em São Paulo. */
export const CRON_LIMPEZA_WEBHOOKS = '0 4 * * *';
export const FUSO_LIMPEZA_WEBHOOKS = 'America/Sao_Paulo';
