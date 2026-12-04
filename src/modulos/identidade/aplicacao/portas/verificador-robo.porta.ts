export const VERIFICADOR_ROBO = Symbol('VERIFICADOR_ROBO');

export type AcaoTurnstile = 'cadastro' | 'login' | 'redefinicao';

/** Cloudflare Turnstile (RF-AUT-07). Falha fechada: qualquer dúvida devolve `false`. */
export interface VerificadorRoboPorta {
  verificar(entrada: { token: string; ip: string; acaoEsperada: AcaoTurnstile }): Promise<boolean>;
}
