import type { RegistroAuditoria, TipoAtor } from '../dominio/registro-auditoria.entidade';

export const AUDITORIA_REPOSITORIO = Symbol('AUDITORIA_REPOSITORIO');

/** Filtros da consulta da plataforma (spec 010, RF24); período `[inicio, fim)`. */
export interface FiltroAuditoria {
  acao?: string;
  organizacaoId?: string;
  atorId?: string;
  recursoTipo?: string;
  recursoId?: string;
  inicio?: Date;
  fim?: Date;
  pagina: number;
  tamanho: number;
}

/** Linha da trilha como foi gravada (dados já redigidos na gravação). */
export interface RegistroAuditoriaLido {
  id: string;
  ocorridoEm: Date;
  acao: string;
  atorTipo: TipoAtor;
  atorId: string | null;
  organizacaoId: string | null;
  recursoTipo: string;
  recursoId: string | null;
  ip: string | null;
  rastreio: string | null;
  dados: Record<string, unknown>;
}

/** Inserção e consulta: a tabela é imutável (gatilho no banco recusa UPDATE e DELETE). */
export interface AuditoriaRepositorio {
  inserir(registro: RegistroAuditoria): Promise<void>;
  /** Mais recentes primeiro (spec 010, RF24). */
  listar(filtro: FiltroAuditoria): Promise<{ itens: RegistroAuditoriaLido[]; total: number }>;
}
