import type { PrazosSessao } from '../dominio/sessao.entidade';
import type { RegraFalhasLogin } from './portas/contador-falhas-login.porta';

export const OPCOES_IDENTIDADE = Symbol('OPCOES_IDENTIDADE');

/** Configuração do módulo identidade, lida do ambiente validado (spec 002). */
export interface OpcoesIdentidade {
  /** Origem do app, base dos links dos e-mails e dos redirecionamentos do Google. */
  appUrl: string;
  sessao: PrazosSessao;
  confirmacaoEmailValidadeSegundos: number;
  redefinicaoSenhaValidadeSegundos: number;
  falhasLogin: RegraFalhasLogin;
  reenvioConfirmacaoPorHora: number;
  emissorDoisFatores: string;
}

/** Desafio de 2FA: 5 minutos e até 5 erros (RF13, RF15). */
export const DESAFIO_VALIDADE_SEGUNDOS = 300;
export const DESAFIO_ERROS_MAXIMOS = 5;
/** Tentativa de login com Google: 10 minutos (RF26). */
export const TENTATIVA_OIDC_VALIDADE_SEGUNDOS = 600;
/** Janela do limite de reenvio de confirmação (RNF04): uma hora. */
export const JANELA_REENVIO_SEGUNDOS = 3600;

/** Monta `APP_URL` + caminho relativo, sem duplicar a barra. */
export function urlDoApp(appUrl: string, caminho: string): string {
  return `${appUrl.replace(/\/+$/, '')}${caminho}`;
}
