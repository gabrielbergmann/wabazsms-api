import type { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';

export const AVISOS_RECARGA = Symbol('AVISOS_RECARGA');

export interface RecargaConfirmadaAviso {
  recargaId: string;
  organizacaoId: string;
  usuarioId: string;
  valor: Dinheiro;
  saldoDisponivel: Dinheiro;
  confirmadaEm: Date;
}

/** Notificações e e-mail da recarga (RF24, RF26), chamados depois do commit. */
export interface AvisosRecargaPorta {
  recargaConfirmada(aviso: RecargaConfirmadaAviso): Promise<void>;
  recargaEmAnalise(aviso: { recargaId: string; organizacaoId: string }): Promise<void>;
}
