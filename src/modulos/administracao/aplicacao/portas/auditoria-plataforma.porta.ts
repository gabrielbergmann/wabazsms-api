import type { Pagina } from '../contratos-plataforma';

export const AUDITORIA_PLATAFORMA = Symbol('AUDITORIA_PLATAFORMA');

export interface RegistroAuditoriaPlataforma {
  id: string;
  ocorridoEm: Date;
  acao: string;
  atorTipo: string;
  atorId: string | null;
  organizacaoId: string | null;
  recursoTipo: string;
  recursoId: string | null;
  ip: string | null;
  rastreio: string | null;
  /** Já redigidos na gravação (sem segredo). */
  dados: Record<string, unknown>;
}

export interface FiltroAuditoriaPlataforma {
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

/** Trilha de auditoria pelo caso de uso exportado da 001. */
export interface AuditoriaPlataformaPorta {
  listar(filtro: FiltroAuditoriaPlataforma): Promise<Pagina<RegistroAuditoriaPlataforma>>;
}
