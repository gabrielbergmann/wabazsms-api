export const SESSOES_EXTENSAO = Symbol('SESSOES_EXTENSAO');

export interface AberturaSessaoExtensao {
  usuarioId: string;
  sessaoAutorizadoraId: string;
  organizacaoId: string;
  extensaoId: string;
  ip: string;
  agenteUsuario: string;
}

export interface SessaoExtensao {
  token: string;
  sessaoId: string;
  expiraEm: Date;
  nomeUsuario: string;
}

/** Sessões da extensão pela identidade (spec 002). */
export interface SessoesExtensaoPorta {
  /** `null` se o usuário não pode entrar ou se a sessão que autorizou terminou (RF05). */
  abrir(entrada: AberturaSessaoExtensao): Promise<SessaoExtensao | null>;
  encerrar(entrada: {
    usuarioId: string;
    sessaoId: string;
  }): Promise<{ extensaoId: string | null }>;
}
