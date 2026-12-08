import type { AtorPlataforma } from '../ator-plataforma';
import type { Pagina, StatusOrganizacaoPlataforma } from '../contratos-plataforma';

export const ORGANIZACOES_PLATAFORMA = Symbol('ORGANIZACOES_PLATAFORMA');

/** Organização com o documento inteiro; quem expõe mascara (RNF04). */
export interface OrganizacaoPlataforma {
  id: string;
  nome: string;
  documentoTipo: 'CPF' | 'CNPJ';
  documentoNumero: string;
  emailContato: string;
  telefone: string | null;
  status: StatusOrganizacaoPlataforma;
  bloqueadaEm: Date | null;
  bloqueioMotivo: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface MembroPlataforma {
  usuarioId: string;
  nome: string;
  email: string;
  perfil: string;
  status: string;
  ultimoAcessoEm: Date | null;
  criadoEm: Date;
}

export interface OrganizacaoComMembros {
  organizacao: OrganizacaoPlataforma;
  membros: MembroPlataforma[];
  totalMembros: number;
}

/** Vínculo ativo de um usuário (detalhe do usuário, RF16). */
export interface VinculoUsuarioPlataforma {
  organizacaoId: string;
  nome: string;
  perfil: string;
  status: StatusOrganizacaoPlataforma;
}

export interface FiltroOrganizacoesPlataforma {
  busca?: string;
  status?: StatusOrganizacaoPlataforma;
  pagina: number;
  tamanho: number;
}

export interface EntradaBloqueioOrganizacao {
  organizacaoId: string;
  motivo: string;
  ator: AtorPlataforma;
}

/** Organizações, membros e bloqueio pelos casos de uso exportados da 002/003. */
export interface OrganizacoesPlataformaPorta {
  listar(filtro: FiltroOrganizacoesPlataforma): Promise<Pagina<OrganizacaoPlataforma>>;
  /** `null` quando a organização não existe. */
  obter(organizacaoId: string): Promise<OrganizacaoComMembros | null>;
  existe(organizacaoId: string): Promise<boolean>;
  /** Nome por id (ids desconhecidos ficam de fora). */
  nomes(organizacaoIds: readonly string[]): Promise<Map<string, string>>;
  /** A 003 audita `plataforma.organizacao_bloqueada`; `false` quando não existe. */
  bloquear(entrada: EntradaBloqueioOrganizacao): Promise<boolean>;
  /** A 003 audita `plataforma.organizacao_desbloqueada`; `false` quando não existe. */
  desbloquear(entrada: EntradaBloqueioOrganizacao): Promise<boolean>;
  organizacoesDoUsuario(usuarioId: string): Promise<VinculoUsuarioPlataforma[]>;
}
