import type { ImagemLanding, UsoImagemLanding } from '../../dominio/imagem-landing';

export const IMAGEM_LANDING_REPOSITORIO = Symbol('IMAGEM_LANDING_REPOSITORIO');

export interface ImagemLandingRepositorio {
  inserir(imagem: ImagemLanding): Promise<void>;
  buscar(landingId: string, imagemId: string): Promise<ImagemLanding | null>;
  /** Mais antigas primeiro. */
  listarDaLanding(landingId: string): Promise<ImagemLanding[]>;
  listarDasLandings(landingIds: readonly string[]): Promise<ImagemLanding[]>;
  contar(landingId: string, uso: UsoImagemLanding): Promise<number>;
  remover(ids: readonly string[]): Promise<void>;
}
