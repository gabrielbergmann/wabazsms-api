import type { RegistroAuditoria } from '../dominio/registro-auditoria.entidade';

export const AUDITORIA_REPOSITORIO = Symbol('AUDITORIA_REPOSITORIO');

/** Só inserção: a tabela é imutável (gatilho no banco recusa UPDATE e DELETE). */
export interface AuditoriaRepositorio {
  inserir(registro: RegistroAuditoria): Promise<void>;
}
