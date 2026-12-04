export const CONTADOR_FALHAS_LOGIN = Symbol('CONTADOR_FALHAS_LOGIN');

export interface RegraFalhasLogin {
  maximo: number;
  janelaSegundos: number;
  bloqueioSegundos: number;
}

/** Falhas de login por conta (ADR-009 da spec 002), pela chave do SHA-256 do e-mail. */
export interface ContadorFalhasLoginPorta {
  estaBloqueado(chave: string, regra: RegraFalhasLogin): Promise<boolean>;
  registrarFalha(chave: string, regra: RegraFalhasLogin): Promise<void>;
  zerar(chave: string): Promise<void>;
}
