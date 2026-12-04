import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { ServidorOidcFalso } from '../../../../../test/falsos/servidor-oidc';
import { ProvedorOidcGoogle } from './provedor-oidc-google';

const REDIRECT = 'http://localhost:3333/v1/autenticacao/google/retorno';

describe('ProvedorOidcGoogle (contra servidor OIDC falso local)', () => {
  const servidor = new ServidorOidcFalso();
  let provedor: ProvedorOidcGoogle;

  beforeAll(async () => {
    const emissorUrl = await servidor.iniciar();
    provedor = new ProvedorOidcGoogle({
      emissorUrl,
      clientId: servidor.clientId,
      clientSecret: servidor.clientSecret,
      redirectUri: REDIRECT,
      permitirHttp: true,
    });
  });

  afterAll(() => servidor.encerrar());

  it('sem credenciais fica desativado', async () => {
    const desativado = new ProvedorOidcGoogle(null);
    expect(desativado.habilitado()).toBe(false);
    await expect(desativado.montarUrlAutorizacao()).rejects.toThrow('desativado');
  });

  it('monta a URL com PKCE S256, state, nonce e prompt=select_account', async () => {
    expect(provedor.habilitado()).toBe(true);
    const { url, tentativa } = await provedor.montarUrlAutorizacao();
    const parametros = new URL(url).searchParams;
    expect(parametros.get('client_id')).toBe(servidor.clientId);
    expect(parametros.get('redirect_uri')).toBe(REDIRECT);
    expect(parametros.get('scope')).toBe('openid email profile');
    expect(parametros.get('code_challenge_method')).toBe('S256');
    expect(parametros.get('prompt')).toBe('select_account');
    expect(parametros.get('state')).toBe(tentativa.state);
    expect(parametros.get('nonce')).toBe(tentativa.nonce);
  });

  it('conclui validando o id_token e lê sub, e-mail verificado (texto "true") e nome', async () => {
    const { url, tentativa } = await provedor.montarUrlAutorizacao();
    const retorno = servidor.autorizar(url, {
      sub: 'sub-123',
      email: 'Maria@Gmail.com',
      email_verified: 'true',
      name: 'Maria',
    });
    expect(await provedor.concluir(retorno, tentativa)).toEqual({
      sujeito: 'sub-123',
      email: 'maria@gmail.com',
      emailVerificado: true,
      nome: 'Maria',
    });
  });

  it('sem e-mail ou nome devolve nulos', async () => {
    const { url, tentativa } = await provedor.montarUrlAutorizacao();
    const retorno = servidor.autorizar(url, { sub: 'sub-456' });
    expect(await provedor.concluir(retorno, tentativa)).toEqual({
      sujeito: 'sub-456',
      email: null,
      emailVerificado: false,
      nome: null,
    });
  });

  it('recusa state trocado, PKCE de outra tentativa e aud de outro cliente', async () => {
    const primeira = await provedor.montarUrlAutorizacao();
    const segunda = await provedor.montarUrlAutorizacao();
    const conta = { sub: 's', email: 'a@b.com', email_verified: true };

    await expect(
      provedor.concluir(servidor.autorizar(primeira.url, conta), segunda.tentativa),
    ).rejects.toThrow();

    const misturada = { ...primeira.tentativa, codeVerifier: segunda.tentativa.codeVerifier };
    await expect(
      provedor.concluir(servidor.autorizar(primeira.url, conta), misturada),
    ).rejects.toThrow();

    servidor.audienciaForcada = 'outro-cliente';
    try {
      await expect(
        provedor.concluir(servidor.autorizar(primeira.url, conta), primeira.tentativa),
      ).rejects.toThrow();
    } finally {
      servidor.audienciaForcada = null;
    }
  });

  it('falha de descoberta não fica em cache e não aceita http sem permissão', async () => {
    const semPermissao = new ProvedorOidcGoogle({
      emissorUrl: servidor.emissor,
      clientId: 'c',
      clientSecret: 's',
      redirectUri: REDIRECT,
      permitirHttp: false,
    });
    await expect(semPermissao.montarUrlAutorizacao()).rejects.toThrow();
    await expect(semPermissao.montarUrlAutorizacao()).rejects.toThrow();
  });
});
