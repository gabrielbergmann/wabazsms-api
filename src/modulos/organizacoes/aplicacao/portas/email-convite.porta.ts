import type { PerfilMembro } from '../../dominio/membro.entidade';

export const EMAIL_CONVITE = Symbol('EMAIL_CONVITE');

export interface EmailConvite {
  conviteId: string;
  /** Número do envio: compõe o `jobId` (`email-CONVITE-<conviteId>-<envios>`). */
  envios: number;
  para: string;
  convidadoPor: string;
  organizacao: string;
  perfil: PerfilMembro;
  expiraEm: Date;
  /** `APP_URL/convites/aceitar?token=...`: vai cifrado no job. */
  link: string;
}

/** E-mail `CONVITE` (RF16, RF-NOT-01), enfileirado pelo módulo notificacoes. */
export interface EmailConvitePorta {
  enfileirar(email: EmailConvite): Promise<void>;
}
