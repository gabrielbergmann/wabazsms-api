import type { WabaMeta } from '../../dominio/conta-meta';

export const WABA_META_REPOSITORIO = Symbol('WABA_META_REPOSITORIO');

export interface WabaMetaRepositorio {
  buscarPorId(id: string): Promise<WabaMeta | null>;
  buscarDaOrganizacao(organizacaoId: string, id: string): Promise<WabaMeta | null>;
  buscarPorMetaId(organizacaoId: string, metaWabaId: string): Promise<WabaMeta | null>;
  listarDaBm(bmId: string): Promise<WabaMeta[]>;
  listarDaOrganizacao(organizacaoId: string): Promise<WabaMeta[]>;
  /** Todas as organizações que têm a WABA (webhook, RF28). */
  listarPorMetaId(metaWabaId: string): Promise<WabaMeta[]>;
  salvar(waba: WabaMeta): Promise<void>;
  /**
   * Apaga as WABAs da BM fora de `metaWabaIds` (e os números delas), menos as que têm ativação
   * `EM_ANDAMENTO`.
   */
  apagarDaBmExceto(bmId: string, metaWabaIds: readonly string[]): Promise<void>;
  atualizar(id: string, campos: Partial<Omit<WabaMeta, 'id' | 'organizacaoId'>>): Promise<void>;
}
