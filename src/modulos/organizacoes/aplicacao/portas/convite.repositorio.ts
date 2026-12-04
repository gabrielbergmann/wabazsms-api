import type { Convite, SituacaoConvite } from '../../dominio/convite.entidade';

export const CONVITE_REPOSITORIO = Symbol('CONVITE_REPOSITORIO');

export interface FiltroConvites {
  organizacaoId: string;
  pagina: number;
  tamanho: number;
  situacao?: SituacaoConvite;
  /** Referência para separar `PENDENTE` de `EXPIRADO`. */
  agora: Date;
}

export interface ConviteRepositorio {
  inserir(convite: Convite): Promise<void>;
  salvar(convite: Convite): Promise<void>;
  buscarPorId(organizacaoId: string, id: string): Promise<Convite | null>;
  /** Pelo SHA-256 do token, com a linha bloqueada (`FOR UPDATE`) dentro de transação. */
  buscarPorTokenHash(tokenHash: string, bloquear?: boolean): Promise<Convite | null>;
  /** Convites com status `PENDENTE` (vigentes ou vencidos) do e-mail na organização. */
  listarPendentesDoEmail(organizacaoId: string, email: string): Promise<Convite[]>;
  contarPendentesVigentes(organizacaoId: string, agora: Date): Promise<number>;
  /** Mais novos primeiro. */
  listar(filtro: FiltroConvites): Promise<{ itens: Convite[]; total: number }>;
}
