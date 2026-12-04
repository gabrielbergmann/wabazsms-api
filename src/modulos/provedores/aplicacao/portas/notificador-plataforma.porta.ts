export const NOTIFICADOR_PLATAFORMA = Symbol('NOTIFICADOR_PLATAFORMA');

export interface NotificacaoPlataforma {
  /** `provedores.saldo_baixo` ou `provedores.retirado`. */
  tipo: 'provedores.saldo_baixo' | 'provedores.retirado';
  /** Código do provedor (`SMS24H`, ...): referência e deduplicação da notificação. */
  provedor: string;
  titulo: string;
  mensagem: string;
  link: string;
}

/**
 * Avisa os Super Admins (RF23, RF24). Implementada com a `CriarNotificacaoCasoDeUso` da spec
 * 003 (destino `{ perfilPlataforma: "SUPER_ADMIN" }`, ADR-005.10).
 */
export interface NotificadorPlataformaPorta {
  notificarSuperAdmins(notificacao: NotificacaoPlataforma): Promise<void>;
}
