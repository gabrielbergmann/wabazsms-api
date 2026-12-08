export const NOTIFICADOR_LANDINGS = Symbol('NOTIFICADOR_LANDINGS');

export interface AvisoVencimentoLanding {
  organizacaoId: string;
  landingId: string;
  nome: string;
  venceEm: Date;
  /** Quem fez a última publicação ou renovação; `null` se não houver. */
  publicadorId: string | null;
}

/**
 * Notificação `landing.perto_de_vencer` (RF20) para quem publicou e para os Admins, uma só
 * por vencimento. Participa da transação de quem chama.
 */
export interface NotificadorLandingsPorta {
  avisarPertoDeVencer(aviso: AvisoVencimentoLanding): Promise<void>;
}
