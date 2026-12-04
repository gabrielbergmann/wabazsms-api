import * as client from 'openid-client';
import type {
  IdentidadeOidc,
  InicioOidc,
  ProvedorOidcPorta,
} from '../../aplicacao/portas/provedor-oidc.porta';
import type { TentativaOidc } from '../../aplicacao/portas/tentativa-oidc.repositorio';

export interface OpcoesGoogleOidc {
  emissorUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Emissor `http://` só fora de produção (servidor OIDC falso dos testes). */
  permitirHttp: boolean;
}

const ESCOPOS = 'openid email profile';

function textoOuNulo(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

/**
 * Login com Google por `openid-client` 6.9.1 (guia `google-oauth.md`): descoberta, PKCE S256,
 * `state`, `nonce` e assinatura do `id_token` pelo JWKS (`enableNonRepudiationChecks`).
 */
export class ProvedorOidcGoogle implements ProvedorOidcPorta {
  private configuracao: Promise<client.Configuration> | null = null;

  constructor(private readonly opcoes: OpcoesGoogleOidc | null) {}

  habilitado(): boolean {
    return this.opcoes !== null;
  }

  async montarUrlAutorizacao(): Promise<InicioOidc> {
    const { configuracao, opcoes } = await this.obter();
    const codeVerifier = client.randomPKCECodeVerifier();
    const state = client.randomState();
    const nonce = client.randomNonce();
    const url = client.buildAuthorizationUrl(configuracao, {
      redirect_uri: opcoes.redirectUri,
      scope: ESCOPOS,
      code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: 'S256',
      state,
      nonce,
      prompt: 'select_account',
    });
    return { url: url.href, tentativa: { codeVerifier, state, nonce } };
  }

  async concluir(
    parametrosRetorno: string,
    tentativa: Omit<TentativaOidc, 'retorno'>,
  ): Promise<IdentidadeOidc> {
    const { configuracao, opcoes } = await this.obter();
    // A URL de retorno parte da configurada, nunca do `Host` da requisição.
    const urlAtual = new URL(opcoes.redirectUri);
    urlAtual.search = parametrosRetorno;
    const tokens = await client.authorizationCodeGrant(configuracao, urlAtual, {
      pkceCodeVerifier: tentativa.codeVerifier,
      expectedState: tentativa.state,
      expectedNonce: tentativa.nonce,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    if (claims === undefined) throw new Error('Google não devolveu id_token');
    const verificado = claims['email_verified'];
    return {
      sujeito: claims.sub,
      email: textoOuNulo(claims['email'])?.toLowerCase() ?? null,
      emailVerificado: verificado === true || verificado === 'true',
      nome: textoOuNulo(claims['name']),
    };
  }

  private async obter(): Promise<{ configuracao: client.Configuration; opcoes: OpcoesGoogleOidc }> {
    const opcoes = this.opcoes;
    if (opcoes === null) throw new Error('Login com Google desativado');
    this.configuracao ??= this.descobrir(opcoes);
    try {
      return { configuracao: await this.configuracao, opcoes };
    } catch (erro) {
      // Falha de descoberta não fica em cache: a próxima tentativa refaz.
      this.configuracao = null;
      throw erro;
    }
  }

  private async descobrir(opcoes: OpcoesGoogleOidc): Promise<client.Configuration> {
    const emissor = new URL(opcoes.emissorUrl);
    const execute =
      opcoes.permitirHttp && emissor.protocol === 'http:'
        ? // eslint-disable-next-line @typescript-eslint/no-deprecated -- a biblioteca marca como obsoleto só para chamar atenção; aqui vale só fora de produção, para o servidor OIDC falso dos testes.
          [client.allowInsecureRequests]
        : [];
    const configuracao = await client.discovery(
      emissor,
      opcoes.clientId,
      undefined,
      client.ClientSecretPost(opcoes.clientSecret),
      { execute },
    );
    client.enableNonRepudiationChecks(configuracao);
    return configuracao;
  }
}
