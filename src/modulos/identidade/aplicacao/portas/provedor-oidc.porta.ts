import type { TentativaOidc } from './tentativa-oidc.repositorio';

export const PROVEDOR_OIDC = Symbol('PROVEDOR_OIDC');

export interface IdentidadeOidc {
  sujeito: string;
  email: string | null;
  emailVerificado: boolean;
  nome: string | null;
}

export interface InicioOidc {
  url: string;
  tentativa: Omit<TentativaOidc, 'retorno'>;
}

/** Login com Google (OIDC + PKCE, `openid-client`). */
export interface ProvedorOidcPorta {
  /** `false` quando as credenciais não estão configuradas (DP-16). */
  habilitado(): boolean;
  montarUrlAutorizacao(): Promise<InicioOidc>;
  /**
   * Troca o código e valida o `id_token` (assinatura, `iss`, `aud`, `exp`, `nonce`, `state`,
   * PKCE). `parametrosRetorno` é a query recebida no retorno. Lança em qualquer falha.
   */
  concluir(
    parametrosRetorno: string,
    tentativa: Omit<TentativaOidc, 'retorno'>,
  ): Promise<IdentidadeOidc>;
}
