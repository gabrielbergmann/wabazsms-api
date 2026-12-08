import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type { AtorPlataforma } from '../ator-plataforma';
import type {
  Pagina,
  PrazoLandingPlataforma,
  StatusLandingPlataforma,
} from '../contratos-plataforma';

export const LANDINGS_PLATAFORMA = Symbol('LANDINGS_PLATAFORMA');

export interface LandingPlataforma {
  id: string;
  organizacaoId: string;
  nome: string;
  slug: string | null;
  /** Status efetivo (publicada já vencida aparece como `VENCIDA`). */
  status: StatusLandingPlataforma;
  url: string | null;
  /** Conteúdo da página (textos, cores, links), como o cliente editou. */
  conteudo: Record<string, unknown>;
  publicadaPrimeiraVezEm: Date | null;
  venceEm: Date | null;
  retiradaEm: Date | null;
  retiradaMotivo: string | null;
  criadoPorUsuarioId: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface PublicacaoLandingPlataforma {
  id: string;
  tipo: string;
  prazoHoras: number;
  preco: Dinheiro;
  venceEmAntes: Date | null;
  venceEmDepois: Date;
  criadoPorUsuarioId: string;
  criadoEm: Date;
}

export interface LandingPlataformaDetalhe {
  landing: LandingPlataforma;
  publicacoes: PublicacaoLandingPlataforma[];
}

export interface FiltroLandingsPlataforma {
  organizacaoId?: string;
  status?: StatusLandingPlataforma;
  slug?: string;
  pagina: number;
  tamanho: number;
}

export interface PrecoLandingPlataforma {
  prazoHoras: PrazoLandingPlataforma;
  preco: Dinheiro;
  atualizadoEm: Date;
  atualizadoPorUsuarioId: string | null;
}

/** Landings e preços por prazo pelos casos de uso exportados da 008. */
export interface LandingsPlataformaPorta {
  listar(filtro: FiltroLandingsPlataforma): Promise<Pagina<LandingPlataforma>>;
  /** `null` quando a landing não existe. */
  obter(landingId: string): Promise<LandingPlataformaDetalhe | null>;
  /**
   * Retirada da 008 (sem reembolso; a 008 audita `landing.retirada`). `false` quando a landing
   * não existe.
   */
  retirar(entrada: { landingId: string; motivo: string; ator: AtorPlataforma }): Promise<boolean>;
  contarDaOrganizacao(organizacaoId: string): Promise<number>;
  precos(): Promise<PrecoLandingPlataforma[]>;
  definirPreco(
    prazoHoras: PrazoLandingPlataforma,
    preco: Dinheiro,
    ator: AtorPlataforma,
  ): Promise<PrecoLandingPlataforma>;
}
