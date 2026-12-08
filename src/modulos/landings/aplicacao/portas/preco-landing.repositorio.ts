import type { PrazoLanding } from '../../dominio/prazo-landing.valor';
import type { PrecoLanding } from '../../dominio/preco-landing';

export const PRECO_LANDING_REPOSITORIO = Symbol('PRECO_LANDING_REPOSITORIO');

export interface PrecoLandingRepositorio {
  /** Prazos com linha gravada, do menor para o maior (prazo sem linha = indisponível). */
  listar(): Promise<PrecoLanding[]>;
  buscar(prazo: PrazoLanding): Promise<PrecoLanding | null>;
  salvar(preco: PrecoLanding): Promise<void>;
  remover(prazo: PrazoLanding): Promise<void>;
}
