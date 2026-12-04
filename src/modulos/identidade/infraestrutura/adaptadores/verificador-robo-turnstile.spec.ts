import { describe, expect, it } from '@jest/globals';
import { type OpcoesTurnstile, VerificadorRoboTurnstile } from './verificador-robo-turnstile';

const OPCOES: OpcoesTurnstile = {
  secret: 'segredo',
  siteverifyUrl: 'http://siteverify.teste/verify',
  verificarHostname: true,
  hostnamesPermitidos: ['app.sms.cronn.dev'],
};

const ENTRADA = { token: 'token', ip: '203.0.113.10', acaoEsperada: 'login' as const };

type Resposta = Record<string, unknown> | Error;

/** Siteverify falso: devolve as respostas na ordem e guarda os corpos recebidos. */
function siteverify(...respostas: Resposta[]) {
  const corpos: URLSearchParams[] = [];
  const buscar = (_url: string, init: RequestInit): Promise<Response> => {
    corpos.push(new URLSearchParams(init.body as URLSearchParams));
    const proxima = respostas.shift() ?? { success: false };
    if (proxima instanceof Error) return Promise.reject(proxima);
    return Promise.resolve(new Response(JSON.stringify(proxima), { status: 200 }));
  };
  return { buscar, corpos };
}

const avisos: unknown[] = [];
const logger = { warn: (...args: unknown[]) => avisos.push(args) };

describe('VerificadorRoboTurnstile', () => {
  it('aprova com success, action e hostname certos, mandando secret, ip e idempotency_key', async () => {
    const falso = siteverify({ success: true, action: 'login', hostname: 'app.sms.cronn.dev' });
    const verificador = new VerificadorRoboTurnstile(OPCOES, logger, falso.buscar);
    expect(await verificador.verificar(ENTRADA)).toBe(true);
    const [corpo] = falso.corpos;
    expect(corpo?.get('secret')).toBe('segredo');
    expect(corpo?.get('response')).toBe('token');
    expect(corpo?.get('remoteip')).toBe('203.0.113.10');
    expect(corpo?.get('idempotency_key')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([
    ['success falso', { success: false, 'error-codes': ['invalid-input-response'] }],
    ['action de outra tela', { success: true, action: 'cadastro', hostname: 'app.sms.cronn.dev' }],
    ['hostname fora da lista', { success: true, action: 'login', hostname: 'outro.site' }],
    ['sem hostname', { success: true, action: 'login' }],
    ['resposta fora do formato', { ok: true }],
  ])('recusa com %s', async (_caso, resposta) => {
    const verificador = new VerificadorRoboTurnstile(OPCOES, logger, siteverify(resposta).buscar);
    expect(await verificador.verificar(ENTRADA)).toBe(false);
  });

  it('recusa token vazio ou com mais de 2048 caracteres sem chamar a Cloudflare', async () => {
    const falso = siteverify({ success: true });
    const verificador = new VerificadorRoboTurnstile(OPCOES, logger, falso.buscar);
    expect(await verificador.verificar({ ...ENTRADA, token: '' })).toBe(false);
    expect(await verificador.verificar({ ...ENTRADA, token: 'x'.repeat(2049) })).toBe(false);
    expect(falso.corpos).toHaveLength(0);
  });

  it('chave de teste não traz action: aceita; checagem de hostname pode ser desligada', async () => {
    const resposta = {
      success: true,
      hostname: 'example.com',
      metadata: { result_with_testing_key: true },
    };
    const verificador = new VerificadorRoboTurnstile(
      { ...OPCOES, verificarHostname: false },
      logger,
      siteverify(resposta).buscar,
    );
    expect(await verificador.verificar(ENTRADA)).toBe(true);
  });

  it('repete com o mesmo idempotency_key em internal-error e falha de rede, até 3 vezes', async () => {
    const falso = siteverify(
      new TypeError('fetch failed'),
      { success: false, 'error-codes': ['internal-error'] },
      { success: true, action: 'login', hostname: 'app.sms.cronn.dev' },
    );
    const verificador = new VerificadorRoboTurnstile(OPCOES, logger, falso.buscar);
    expect(await verificador.verificar(ENTRADA)).toBe(true);
    expect(falso.corpos).toHaveLength(3);
    const chaves = new Set(falso.corpos.map((corpo) => corpo.get('idempotency_key')));
    expect(chaves.size).toBe(1);
  });

  it('falha fechada depois de 3 falhas de rede', async () => {
    const erro = new TypeError('fetch failed');
    const falso = siteverify(erro, erro, erro, { success: true });
    const verificador = new VerificadorRoboTurnstile(OPCOES, logger, falso.buscar);
    expect(await verificador.verificar(ENTRADA)).toBe(false);
    expect(falso.corpos).toHaveLength(3);
  });

  it('usa o fetch global por padrão (falha de rede vira recusa)', async () => {
    const verificador = new VerificadorRoboTurnstile(
      { ...OPCOES, siteverifyUrl: 'http://127.0.0.1:1/verify', tempoLimiteMs: 500 },
      logger,
    );
    expect(await verificador.verificar(ENTRADA)).toBe(false);
  });
});
