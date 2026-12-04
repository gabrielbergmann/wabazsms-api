import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Claims que o "Google" falso põe no `id_token`. */
export interface ContaOidcFalsa {
  sub: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
}

interface CodigoEmitido {
  conta: ContaOidcFalsa;
  nonce: string;
  desafioPkce: string;
  redirectUri: string;
}

const base64url = (valor: Buffer | string): string => Buffer.from(valor).toString('base64url');

async function lerCorpo(req: IncomingMessage): Promise<URLSearchParams> {
  const partes: Buffer[] = [];
  for await (const parte of req) partes.push(Buffer.from(parte as Uint8Array));
  return new URLSearchParams(Buffer.concat(partes).toString());
}

function responderJson(res: ServerResponse, status: number, corpo: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(corpo));
}

/**
 * Provedor OIDC falso (descoberta, JWKS e token) com `node:http` e `node:crypto`, para testar
 * o login com Google sem chamar o Google (spec 002, Integrações externas).
 */
export class ServidorOidcFalso {
  private servidor: Server | null = null;
  private readonly chaves = generateKeyPairSync('rsa', { modulusLength: 2048 });
  private readonly kid = randomBytes(8).toString('hex');
  private readonly codigos = new Map<string, CodigoEmitido>();
  /** Troca o `aud` do `id_token` para simular token de outro cliente. */
  audienciaForcada: string | null = null;
  /** Troca o `nonce` do `id_token` (ataque de repetição). */
  nonceForcado: string | null = null;
  /** Estraga a assinatura do `id_token`. */
  corromperAssinatura = false;
  emissor = '';

  constructor(
    readonly clientId = 'cliente-teste',
    readonly clientSecret = 'segredo-teste',
  ) {}

  async iniciar(): Promise<string> {
    this.servidor = createServer((req, res) => {
      this.tratar(req, res).catch((erro: unknown) => {
        responderJson(res, 500, { error: erro instanceof Error ? erro.message : 'erro' });
      });
    });
    await new Promise<void>((resolver) => this.servidor?.listen(0, '127.0.0.1', resolver));
    const { port } = this.servidor.address() as AddressInfo;
    this.emissor = `http://127.0.0.1:${String(port)}`;
    return this.emissor;
  }

  async encerrar(): Promise<void> {
    const servidor = this.servidor;
    if (servidor === null) return;
    await new Promise<void>((resolver, rejeitar) => {
      servidor.close((erro) => {
        if (erro) rejeitar(erro);
        else resolver();
      });
    });
    this.servidor = null;
  }

  /**
   * Faz o papel do usuário que escolheu a conta no Google: lê `state`, `nonce` e o desafio PKCE
   * da URL de autorização e devolve a query do retorno (`?code=...&state=...`).
   */
  autorizar(urlAutorizacao: string, conta: ContaOidcFalsa): string {
    const url = new URL(urlAutorizacao);
    const parametros = url.searchParams;
    const codigo = randomBytes(16).toString('hex');
    this.codigos.set(codigo, {
      conta,
      nonce: parametros.get('nonce') ?? '',
      desafioPkce: parametros.get('code_challenge') ?? '',
      redirectUri: parametros.get('redirect_uri') ?? '',
    });
    return `?${new URLSearchParams({ code: codigo, state: parametros.get('state') ?? '' }).toString()}`;
  }

  private async tratar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const caminho = new URL(req.url ?? '/', this.emissor).pathname;
    if (caminho === '/.well-known/openid-configuration') {
      responderJson(res, 200, {
        issuer: this.emissor,
        authorization_endpoint: `${this.emissor}/autorizar`,
        token_endpoint: `${this.emissor}/token`,
        jwks_uri: `${this.emissor}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['client_secret_post'],
      });
      return;
    }
    if (caminho === '/jwks') {
      const jwk = this.chaves.publicKey.export({ format: 'jwk' });
      responderJson(res, 200, { keys: [{ ...jwk, kid: this.kid, alg: 'RS256', use: 'sig' }] });
      return;
    }
    if (caminho === '/token' && req.method === 'POST') {
      await this.trocarCodigo(await lerCorpo(req), res);
      return;
    }
    responderJson(res, 404, { error: 'not_found' });
  }

  private async trocarCodigo(corpo: URLSearchParams, res: ServerResponse): Promise<void> {
    const emitido = this.codigos.get(corpo.get('code') ?? '');
    this.codigos.delete(corpo.get('code') ?? '');
    const verificador = corpo.get('code_verifier') ?? '';
    const desafio = createHash('sha256').update(verificador).digest('base64url');
    const clienteOk =
      corpo.get('client_id') === this.clientId && corpo.get('client_secret') === this.clientSecret;
    if (
      emitido === undefined ||
      !clienteOk ||
      desafio !== emitido.desafioPkce ||
      corpo.get('redirect_uri') !== emitido.redirectUri
    ) {
      responderJson(res, 400, { error: 'invalid_grant' });
      return;
    }
    const agora = Math.floor(Date.now() / 1000);
    const cabecalho = { alg: 'RS256', kid: this.kid, typ: 'JWT' };
    const carga = {
      iss: this.emissor,
      aud: this.audienciaForcada ?? this.clientId,
      iat: agora,
      exp: agora + 300,
      nonce: this.nonceForcado ?? emitido.nonce,
      ...emitido.conta,
    };
    const conteudo = `${base64url(JSON.stringify(cabecalho))}.${base64url(JSON.stringify(carga))}`;
    const assinatura = sign('sha256', Buffer.from(conteudo), this.chaves.privateKey);
    if (this.corromperAssinatura) assinatura[0] = (assinatura[0] ?? 0) ^ 0xff;
    await Promise.resolve();
    responderJson(res, 200, {
      access_token: randomBytes(16).toString('hex'),
      token_type: 'Bearer',
      expires_in: 300,
      id_token: `${conteudo}.${base64url(assinatura)}`,
    });
  }
}
