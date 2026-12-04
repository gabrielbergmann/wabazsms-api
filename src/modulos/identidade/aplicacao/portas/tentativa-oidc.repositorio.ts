export const TENTATIVA_OIDC_REPOSITORIO = Symbol('TENTATIVA_OIDC_REPOSITORIO');

export interface TentativaOidc {
  codeVerifier: string;
  state: string;
  nonce: string;
  /** Caminho relativo do app para onde voltar. */
  retorno: string;
}

/** Tentativa de login com Google: `oauth:google:<id>`, 600 s, leitura que apaga (uso único). */
export interface TentativaOidcRepositorio {
  salvar(id: string, tentativa: TentativaOidc, segundosDeVida: number): Promise<void>;
  consumir(id: string): Promise<TentativaOidc | null>;
}
