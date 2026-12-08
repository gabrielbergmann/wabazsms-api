import type { BmMeta } from '../../dominio/conta-meta';

export const BM_META_REPOSITORIO = Symbol('BM_META_REPOSITORIO');

export interface BmMetaRepositorio {
  buscarPorId(id: string): Promise<BmMeta | null>;
  buscarDaOrganizacao(organizacaoId: string, id: string): Promise<BmMeta | null>;
  buscarPorMetaId(organizacaoId: string, metaBmId: string): Promise<BmMeta | null>;
  listarDaOrganizacao(organizacaoId: string): Promise<BmMeta[]>;
  /** Ids das BMs `CONECTADA` (rotina de sincronização). */
  listarConectadas(): Promise<string[]>;
  /** Cria ou substitui a BM inteira (conexão e reautorização). */
  salvar(bm: BmMeta): Promise<void>;
  atualizar(id: string, campos: Partial<Omit<BmMeta, 'id' | 'organizacaoId'>>): Promise<void>;
  /** Apaga a BM; WABAs e números vão junto (FK em cascata). */
  apagar(id: string): Promise<void>;
  /** `CONECTADA` → `EXIGE_REAUTORIZACAO`. Falso se a BM já estava marcada ou não existe. */
  marcarExigeReautorizacao(id: string, motivo: string, agora: Date): Promise<boolean>;
}
