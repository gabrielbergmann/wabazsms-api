export const NOTIFICADOR_META = Symbol('NOTIFICADOR_META');

export interface AvisoAtivacao {
  organizacaoId: string;
  ativacaoId: string;
  pedidoId: string;
  usuarioId: string;
  mensagem: string;
}

/** Notificações no app (spec 003) da integração com a Meta. */
export interface NotificadorMetaPorta {
  /** Para os Admins da organização (`meta:gerenciar`), uma vez por ciclo de conexão. */
  reautorizacaoNecessaria(aviso: {
    organizacaoId: string;
    bmId: string;
    nomeBm: string;
    chave: string;
  }): Promise<void>;
  ativacaoConcluida(aviso: AvisoAtivacao): Promise<void>;
  ativacaoFalhou(aviso: AvisoAtivacao): Promise<void>;
}
