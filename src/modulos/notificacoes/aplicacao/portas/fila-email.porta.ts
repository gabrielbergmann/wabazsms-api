import type { ModeloEmail } from '../../dominio/modelos-email';

export const FILA_EMAIL = Symbol('FILA_EMAIL');

/** Dados de um job de e-mail: os parâmetros sensíveis (links com token) vão cifrados. */
export interface TarefaEmail {
  modelo: ModeloEmail;
  para: string;
  parametros: Record<string, string>;
  sensiveisCifrados: string | null;
}

/** Fila `notificacoes-email` (BullMQ na infraestrutura). */
export interface FilaEmailPorta {
  adicionar(idTarefa: string, tarefa: TarefaEmail): Promise<void>;
}
