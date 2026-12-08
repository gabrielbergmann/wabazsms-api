import type { PublicacaoLanding } from '../../dominio/publicacao-landing';

export const PUBLICACAO_LANDING_REPOSITORIO = Symbol('PUBLICACAO_LANDING_REPOSITORIO');

/** Publicações e renovações pagas: só inserção (registro financeiro imutável). */
export interface PublicacaoLandingRepositorio {
  inserir(publicacao: PublicacaoLanding): Promise<void>;
  /** Mais recentes primeiro. */
  listarDaLanding(landingId: string): Promise<PublicacaoLanding[]>;
  /** Quem fez a última publicação ou renovação (destinatário do aviso, RF20). */
  ultimoPublicador(landingId: string): Promise<string | null>;
}
