import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createHmac } from 'node:crypto';
import {
  RegistroChamadasMemoria,
  ServidorHttpFalso,
} from '../../../../../test/falsos/servidor-http-falso';
import { FalhaMeta } from '../../dominio/falha-meta';
import { MetaGraphAdaptador, type OpcoesMetaGraph } from './meta-graph.adaptador';

// Valores de teste, nunca credenciais reais: o adaptador só fala com o servidor falso local.
const TOKEN = 'TOKEN-NEGOCIO-DE-TESTE-NAO-REAL';
const APP_ID = '111222333';
const APP_SECRET = 'segredo-app-de-teste';
const CONFIG_ID = '444555666';
const URL_RETORNO = 'https://app.exemplo.com.br/integracoes/contas-meta';
const CODIGO_OAUTH = 'CODIGO-OAUTH-DE-TESTE';
const PIN = '482915';
const DIGITOS_SMS = '734210';
const PROVA = createHmac('sha256', APP_SECRET).update(TOKEN).digest('hex');
const VERSAO = 'v21.0';

const CAMPOS_NUMERO =
  'id,verified_name,display_phone_number,quality_rating,name_status,new_name_status,' +
  'code_verification_status,status,platform_type,throughput,health_status,' +
  'whatsapp_business_manager_messaging_limit';

describe('MetaGraphAdaptador (servidor HTTP falso, nunca a Meta)', () => {
  const servidor = new ServidorHttpFalso();
  let url: string;
  let registro: RegistroChamadasMemoria;
  let adaptador: MetaGraphAdaptador;

  const opcoes = (extra: Partial<OpcoesMetaGraph> = {}): OpcoesMetaGraph => ({
    urlBase: `${url}/`,
    versao: VERSAO,
    appId: APP_ID,
    appSecret: APP_SECRET,
    configId: CONFIG_ID,
    urlRetorno: URL_RETORNO,
    timeoutMs: 300,
    ...extra,
  });

  /** RF06: nada registrado no log traz token, prova, PIN, código OAuth nem código SMS. */
  const semSegredosNoLog = (): void => {
    const texto = registro.texto();
    for (const segredo of [TOKEN, PROVA, PIN, DIGITOS_SMS, CODIGO_OAUTH, APP_SECRET]) {
      expect(texto).not.toContain(segredo);
    }
    expect(texto).not.toContain('127.0.0.1');
  };

  /** Confere o Bearer e o `appsecret_proof` da última requisição. */
  const conferirAutenticacao = (indice = 0): void => {
    const requisicao = servidor.recebidas[indice];
    expect(requisicao?.cabecalhos.authorization).toBe(`Bearer ${TOKEN}`);
    expect(requisicao?.consulta.get('appsecret_proof')).toBe(PROVA);
    expect(requisicao?.cabecalhos.accept).toBe('application/json');
  };

  beforeAll(async () => {
    url = await servidor.iniciar();
  });

  afterAll(async () => {
    await servidor.parar();
  });

  beforeEach(() => {
    servidor.recebidas.length = 0;
    servidor.rota = () => ({ status: 404, corpo: 'sem rota' });
    registro = new RegistroChamadasMemoria();
    adaptador = new MetaGraphAdaptador(opcoes(), registro);
  });

  it('troca o código por token sem Bearer, com a mesma redirect_uri do login', async () => {
    servidor.rota = () => ({ status: 200, corpo: { access_token: TOKEN, token_type: 'bearer' } });
    expect(await adaptador.trocarCodigoPorToken(CODIGO_OAUTH)).toBe(TOKEN);
    const [requisicao] = servidor.recebidas;
    expect(requisicao?.metodo).toBe('GET');
    expect(requisicao?.caminho).toBe(`/${VERSAO}/oauth/access_token`);
    expect(Object.fromEntries(requisicao?.consulta ?? [])).toEqual({
      client_id: APP_ID,
      client_secret: APP_SECRET,
      redirect_uri: URL_RETORNO,
      code: CODIGO_OAUTH,
    });
    expect(requisicao?.cabecalhos.authorization).toBeUndefined();
    expect(requisicao?.cabecalhos['content-type']).toBeUndefined();
    expect(registro.linhas).toEqual([
      {
        nivel: 'info',
        dados: { operacao: 'trocarCodigoPorToken', status: 200, duracaoMs: expect.any(Number) },
        mensagem: 'chamada a meta',
      },
    ]);
    semSegredosNoLog();
  });

  it('monta a URL do login sem chamar a Meta e sem o segredo do app', () => {
    const login = new URL(adaptador.urlLogin('estado-1'));
    expect(`${login.origin}${login.pathname}`).toBe(
      `https://www.facebook.com/${VERSAO}/dialog/oauth`,
    );
    expect(Object.fromEntries(login.searchParams)).toEqual({
      client_id: APP_ID,
      config_id: CONFIG_ID,
      redirect_uri: URL_RETORNO,
      state: 'estado-1',
      response_type: 'code',
    });
    expect(servidor.recebidas).toEqual([]);
    for (const faltando of [{ appId: null }, { configId: null }]) {
      const semDados = new MetaGraphAdaptador(opcoes(faltando), registro);
      expect(() => semDados.urlLogin('estado-1')).toThrow('integracao com a meta desativada');
    }
  });

  it('confere o token no debug_token: validade, vencimento e ativos por permissão', async () => {
    const dados = {
      app_id: APP_ID,
      is_valid: true,
      expires_at: 1770000000,
      scopes: ['business_management', 'whatsapp_business_management', 'public_profile'],
      granular_scopes: [
        { scope: 'business_management', target_ids: ['9001', '9002'] },
        { scope: 'whatsapp_business_management' },
      ],
    };
    servidor.rota = () => ({ status: 200, corpo: { data: dados } });
    const lido = await adaptador.inspecionarToken(TOKEN);
    expect(lido).toMatchObject({ valido: true, expira: true });
    expect([...lido.permissoes]).toEqual([
      ['business_management', ['9001', '9002']],
      ['whatsapp_business_management', null],
      ['public_profile', null],
    ]);
    const [requisicao] = servidor.recebidas;
    expect(requisicao?.caminho).toBe(`/${VERSAO}/debug_token`);
    expect(Object.fromEntries(requisicao?.consulta ?? [])).toEqual({
      input_token: TOKEN,
      access_token: `${APP_ID}|${APP_SECRET}`,
    });
    expect(requisicao?.cabecalhos.authorization).toBeUndefined();

    servidor.rota = () => ({ status: 200, corpo: { data: { ...dados, app_id: '999' } } });
    expect((await adaptador.inspecionarToken(TOKEN)).valido).toBe(false);
    servidor.rota = () => ({
      status: 200,
      corpo: { data: { app_id: APP_ID, is_valid: false, expires_at: 0 } },
    });
    expect(await adaptador.inspecionarToken(TOKEN)).toEqual({
      valido: false,
      expira: false,
      permissoes: new Map(),
    });
    semSegredosNoLog();
  });

  it('target_ids em formato desconhecido vira lista vazia, nunca "todos"', async () => {
    servidor.rota = () => ({
      status: 200,
      corpo: {
        data: {
          app_id: APP_ID,
          is_valid: true,
          scopes: ['business_management'],
          granular_scopes: [{ scope: 'business_management', target_ids: 'x' }],
        },
      },
    });
    const lido = await adaptador.inspecionarToken(TOKEN);
    expect(lido.permissoes.get('business_management')).toEqual([]);
  });

  it('troca o token pelo de longa duração', async () => {
    servidor.rota = () => ({ status: 200, corpo: { access_token: 'TOKEN-LONGO-DE-TESTE' } });
    expect(await adaptador.alongarToken(TOKEN)).toBe('TOKEN-LONGO-DE-TESTE');
    expect(servidor.recebidas[0]?.caminho).toBe(`/${VERSAO}/oauth/access_token`);
    expect(Object.fromEntries(servidor.recebidas[0]?.consulta ?? [])).toEqual({
      grant_type: 'fb_exchange_token',
      client_id: APP_ID,
      client_secret: APP_SECRET,
      fb_exchange_token: TOKEN,
    });
    semSegredosNoLog();
  });

  it('lista as BMs do usuário página a página', async () => {
    servidor.rota = (requisicao) =>
      requisicao.consulta.get('after') === 'cursor-1'
        ? { status: 200, corpo: { data: [{ id: '9002' }], paging: { cursors: { after: 'fim' } } } }
        : {
            status: 200,
            corpo: {
              data: [{ id: '9001', name: 'Loja' }],
              paging: { next: 'https://graph/proxima', cursors: { after: 'cursor-1' } },
            },
          };
    expect(await adaptador.listarBms(TOKEN)).toEqual([
      { id: '9001', nome: 'Loja' },
      { id: '9002', nome: null },
    ]);
    expect(servidor.recebidas).toHaveLength(2);
    expect(servidor.recebidas[0]?.caminho).toBe(`/${VERSAO}/me/businesses`);
    expect(servidor.recebidas[0]?.consulta.get('fields')).toBe('id,name');
    expect(servidor.recebidas[0]?.consulta.get('limit')).toBe('100');
    conferirAutenticacao(1);
  });

  it('lista as WABAs da BM, próprias e de clientes, e para no teto de páginas', async () => {
    servidor.rota = () => ({ status: 200, corpo: { data: [{ id: '7001', name: 'Conta' }] } });
    const conta = {
      id: '7001',
      nome: 'Conta',
      saude: null,
      motivosSaude: [],
      limiteMensagens: null,
    };
    expect(await adaptador.listarWabasDaBm(TOKEN, '9001', 'PROPRIA')).toEqual([conta]);
    expect(await adaptador.listarWabasDaBm(TOKEN, '9001', 'CLIENTE')).toEqual([conta]);
    expect(servidor.recebidas.map((requisicao) => requisicao.caminho)).toEqual([
      `/${VERSAO}/9001/owned_whatsapp_business_accounts`,
      `/${VERSAO}/9001/client_whatsapp_business_accounts`,
    ]);

    servidor.recebidas.length = 0;
    servidor.rota = () => ({
      status: 200,
      corpo: { data: [], paging: { next: 'x', cursors: { after: 'mesmo' } } },
    });
    expect(await adaptador.listarWabasDaBm(TOKEN, '9001', 'PROPRIA')).toEqual([]);
    expect(servidor.recebidas).toHaveLength(10);
  });

  it('lê a BM com fields e appsecret_proof; campos ausentes ou de outro tipo viram nulo', async () => {
    servidor.rota = () => ({
      status: 200,
      corpo: { id: '9001', name: 'Loja', whatsapp_business_manager_messaging_limit: 'TIER_1K' },
    });
    expect(await adaptador.lerBm(TOKEN, '9001')).toEqual({
      id: '9001',
      nome: 'Loja',
      limiteMensagens: 'TIER_1K',
    });
    const [requisicao] = servidor.recebidas;
    expect(requisicao?.metodo).toBe('GET');
    expect(requisicao?.caminho).toBe(`/${VERSAO}/9001`);
    expect(requisicao?.consulta.get('fields')).toBe(
      'id,name,whatsapp_business_manager_messaging_limit',
    );
    conferirAutenticacao();

    servidor.rota = () => ({ status: 200, corpo: { id: '9001', name: 42 } });
    expect(await adaptador.lerBm(TOKEN, '9001')).toEqual({
      id: '9001',
      nome: null,
      limiteMensagens: null,
    });
    semSegredosNoLog();
  });

  it('codifica o id no caminho', async () => {
    servidor.rota = () => ({ status: 200, corpo: { id: 'a/b' } });
    await adaptador.lerBm(TOKEN, 'a/b');
    expect(servidor.recebidas[0]?.caminho).toBe(`/${VERSAO}/a%2Fb`);
  });

  it('lê a WABA com health_status.can_send_message; outro formato vira nulo', async () => {
    servidor.rota = () => ({
      status: 200,
      corpo: {
        id: '7001',
        name: 'WABA Loja',
        health_status: { can_send_message: 'AVAILABLE', entities: [] },
        whatsapp_business_manager_messaging_limit: 'TIER_10K',
      },
    });
    expect(await adaptador.lerWaba(TOKEN, '7001')).toEqual({
      id: '7001',
      nome: 'WABA Loja',
      saude: 'AVAILABLE',
      motivosSaude: [],
      limiteMensagens: 'TIER_10K',
    });
    expect(servidor.recebidas[0]?.caminho).toBe(`/${VERSAO}/7001`);
    expect(servidor.recebidas[0]?.consulta.get('fields')).toBe(
      'id,name,health_status,whatsapp_business_manager_messaging_limit',
    );
    conferirAutenticacao();

    for (const health_status of [undefined, null, 'AVAILABLE', {}, { can_send_message: 1 }]) {
      servidor.rota = () => ({ status: 200, corpo: { id: '7001', health_status } });
      expect(await adaptador.lerWaba(TOKEN, '7001')).toEqual({
        id: '7001',
        nome: null,
        saude: null,
        motivosSaude: [],
        limiteMensagens: null,
      });
    }
    semSegredosNoLog();
  });

  it('lê os motivos da saúde BLOCKED e ignora itens fora do formato (ADR-022)', async () => {
    const erro = (error_description: unknown, resto: object = {}): object => ({
      error_code: 999001,
      error_description,
      possible_solution: 'Solução fictícia.',
      ...resto,
    });
    const ler = async (entities: unknown): Promise<unknown> => {
      const health_status = { can_send_message: 'BLOCKED', entities };
      servidor.rota = () => ({ status: 200, corpo: { id: '7001', health_status } });
      const { saude, motivosSaude } = await adaptador.lerWaba(TOKEN, '7001');
      expect(saude).toBe('BLOCKED');
      return motivosSaude;
    };

    expect(
      await ler([
        { entity_type: 'WABA', can_send_message: 'BLOCKED', errors: [erro('Motivo um.')] },
        { entity_type: 'APP', can_send_message: 'AVAILABLE' },
        null,
        { errors: [erro('Sem entidade.')] },
        {
          entity_type: 'BUSINESS',
          errors: [
            'texto',
            erro(42),
            erro('a'.repeat(600), { error_code: 'x', possible_solution: 7 }),
          ],
        },
      ]),
    ).toEqual([
      {
        entidade: 'WABA',
        codigo: 999001,
        descricao: 'Motivo um.',
        solucao: 'Solução fictícia.',
      },
      { entidade: 'BUSINESS', codigo: null, descricao: 'a'.repeat(500), solucao: null },
    ]);
    expect(await ler('outro formato')).toEqual([]);
    const muitos = Array.from({ length: 12 }, (_item, indice) => erro(`Motivo ${String(indice)}`));
    expect(await ler([{ entity_type: 'WABA', errors: muitos }])).toHaveLength(10);
  });

  it('assina e cancela a assinatura dos webhooks (POST e DELETE em subscribed_apps)', async () => {
    servidor.rota = () => ({ status: 200, corpo: { success: true } });
    await adaptador.assinarWebhooks(TOKEN, '7001');
    await adaptador.cancelarAssinaturaWebhooks(TOKEN, '7001');
    const [assinar, cancelar] = servidor.recebidas;
    expect(assinar?.metodo).toBe('POST');
    expect(assinar?.caminho).toBe(`/${VERSAO}/7001/subscribed_apps`);
    expect(assinar?.corpo).toBe('');
    expect(assinar?.cabecalhos['content-type']).toBeUndefined();
    expect(cancelar?.metodo).toBe('DELETE');
    expect(cancelar?.caminho).toBe(`/${VERSAO}/7001/subscribed_apps`);
    conferirAutenticacao(0);
    conferirAutenticacao(1);
    expect(registro.linhas.map((linha) => linha.dados['operacao'])).toEqual([
      'assinarWebhooks',
      'cancelarAssinaturaWebhooks',
    ]);
  });

  it('`success: false` é resposta fora do formato', async () => {
    servidor.rota = () => ({ status: 200, corpo: { success: false } });
    const erro = await adaptador.assinarWebhooks(TOKEN, '7001').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(FalhaMeta);
    expect(erro).toMatchObject({
      operacao: 'assinarWebhooks',
      codigo: null,
      subcodigo: null,
      statusHttp: 200,
    });
  });

  it('lista os números com limit 100; throughput em objeto, texto ou outro formato', async () => {
    servidor.rota = () => ({
      status: 200,
      corpo: {
        data: [
          {
            id: '5001',
            display_phone_number: '+55 11 98842-7301',
            verified_name: 'Loja',
            name_status: 'APPROVED',
            code_verification_status: 'VERIFIED',
            status: 'CONNECTED',
            quality_rating: 'GREEN',
            platform_type: 'CLOUD_API',
            throughput: { level: 'STANDARD' },
            health_status: { can_send_message: 'AVAILABLE' },
            whatsapp_business_manager_messaging_limit: 'TIER_1K',
          },
          { id: '5002', display_phone_number: '+55 11 0000-0002', throughput: 'HIGH' },
          { id: '5003', display_phone_number: '+55 11 0000-0003', throughput: { level: 7 } },
          { id: '5004', display_phone_number: '+55 11 0000-0004', throughput: null },
          { id: '5005', display_phone_number: '+55 11 0000-0005', throughput: 3 },
        ],
        paging: { cursors: {} },
      },
    });
    const numeros = await adaptador.listarNumeros(TOKEN, '7001');
    const [requisicao] = servidor.recebidas;
    expect(requisicao?.caminho).toBe(`/${VERSAO}/7001/phone_numbers`);
    expect(requisicao?.consulta.get('fields')).toBe(CAMPOS_NUMERO);
    expect(requisicao?.consulta.get('limit')).toBe('100');
    conferirAutenticacao();
    expect(numeros[0]).toEqual({
      metaNumeroId: '5001',
      numeroExibicao: '+55 11 98842-7301',
      nomeVerificado: 'Loja',
      statusNome: 'APPROVED',
      statusVerificacao: 'VERIFIED',
      status: 'CONNECTED',
      qualidade: 'GREEN',
      plataforma: 'CLOUD_API',
      vazao: 'STANDARD',
      saude: 'AVAILABLE',
      limiteMensagens: 'TIER_1K',
    });
    expect(numeros[1]).toEqual({
      metaNumeroId: '5002',
      numeroExibicao: '+55 11 0000-0002',
      nomeVerificado: null,
      statusNome: null,
      statusVerificacao: null,
      status: null,
      qualidade: null,
      plataforma: null,
      vazao: 'HIGH',
      saude: null,
      limiteMensagens: null,
    });
    expect(numeros.slice(2).map((numero) => numero.vazao)).toEqual([null, null, null]);

    servidor.rota = () => ({ status: 200, corpo: { data: [{ id: '5001' }] } });
    await expect(adaptador.listarNumeros(TOKEN, '7001')).rejects.toMatchObject({
      operacao: 'listarNumeros',
      statusHttp: 200,
    });
    semSegredosNoLog();
  });

  it('adiciona o número com cc 55, telefone e nome em JSON', async () => {
    servidor.rota = () => ({ status: 200, corpo: { id: '5009' } });
    expect(await adaptador.adicionarNumero(TOKEN, '7001', '5511988427301', 'Loja Teste')).toEqual({
      metaNumeroId: '5009',
    });
    const [requisicao] = servidor.recebidas;
    expect(requisicao?.metodo).toBe('POST');
    expect(requisicao?.caminho).toBe(`/${VERSAO}/7001/phone_numbers`);
    expect(requisicao?.cabecalhos['content-type']).toBe('application/json');
    expect(JSON.parse(requisicao?.corpo ?? '{}')).toEqual({
      cc: '55',
      phone_number: '5511988427301',
      verified_name: 'Loja Teste',
    });
    conferirAutenticacao();
    semSegredosNoLog();
    expect(registro.texto()).not.toContain('11988427301');
  });

  it('pede o código por SMS em pt_BR, confirma só os dígitos e registra com o PIN', async () => {
    servidor.rota = () => ({ status: 200, corpo: { success: true } });
    await adaptador.pedirCodigo(TOKEN, '5009');
    await adaptador.confirmarCodigo(TOKEN, '5009', DIGITOS_SMS);
    await adaptador.registrarNumero(TOKEN, '5009', PIN);
    const [pedir, confirmar, registrar] = servidor.recebidas;
    expect(pedir?.metodo).toBe('POST');
    expect(pedir?.caminho).toBe(`/${VERSAO}/5009/request_code`);
    expect(JSON.parse(pedir?.corpo ?? '{}')).toEqual({ code_method: 'SMS', language: 'pt_BR' });
    expect(confirmar?.caminho).toBe(`/${VERSAO}/5009/verify_code`);
    expect(JSON.parse(confirmar?.corpo ?? '{}')).toEqual({ code: DIGITOS_SMS });
    expect(registrar?.caminho).toBe(`/${VERSAO}/5009/register`);
    expect(JSON.parse(registrar?.corpo ?? '{}')).toEqual({
      messaging_product: 'whatsapp',
      pin: PIN,
    });
    for (const indice of [0, 1, 2]) conferirAutenticacao(indice);
    expect(registro.linhas.map((linha) => linha.dados['operacao'])).toEqual([
      'pedirCodigo',
      'confirmarCodigo',
      'registrarNumero',
    ]);
    semSegredosNoLog();
  });

  it('erros da Meta viram FalhaMeta com código, subcódigo e status; o texto não vai ao log', async () => {
    const casos: [number, { code?: number; error_subcode?: number }][] = [
      [401, { code: 190, error_subcode: 463 }],
      [400, { code: 4 }],
      [400, { code: 136024, error_subcode: 2388012 }],
      [500, { code: 2388012 }],
      [400, {}],
    ];
    for (const [status, erroMeta] of casos) {
      servidor.rota = () => ({
        status,
        corpo: {
          error: {
            ...erroMeta,
            message: `Invalid OAuth access token ${TOKEN} pin ${PIN}`,
            type: 'OAuthException',
            fbtrace_id: 'rastreio',
          },
        },
      });
      const erro = await adaptador.registrarNumero(TOKEN, '5009', PIN).catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(FalhaMeta);
      expect(erro).toMatchObject({
        operacao: 'registrarNumero',
        codigo: erroMeta.code ?? null,
        subcodigo: erroMeta.error_subcode ?? null,
        statusHttp: status,
      });
    }
    expect(registro.linhas[0]).toEqual({
      nivel: 'warn',
      dados: {
        operacao: 'registrarNumero',
        status: 401,
        duracaoMs: expect.any(Number),
        codigoMeta: 190,
        subcodigoMeta: 463,
      },
      mensagem: 'erro da meta',
    });
    expect(registro.linhas.every((linha) => linha.nivel === 'warn')).toBe(true);
    expect(registro.texto()).not.toContain('OAuthException');
    expect(registro.texto()).not.toContain('Invalid');
    semSegredosNoLog();
  });

  it.each([
    [
      'error_user_msg antes dos outros',
      { message: '(#100) m', error_user_msg: 'Motivo do usuário.', error_data: { details: 'd' } },
      'Motivo do usuário.',
    ],
    [
      'details antes de message',
      { message: '(#100) m', error_data: { details: 'Detalhe.' } },
      'Detalhe.',
    ],
    [
      'message sem o prefixo do código',
      { message: '(#100) Invalid\n parameter' },
      'Invalid parameter',
    ],
    ['error_data em outro formato', { message: 'Mensagem', error_data: 'texto' }, 'Mensagem'],
    ['sem texto', { message: ' ' }, null],
    ['texto longo', { message: 'x'.repeat(400) }, 'x'.repeat(300)],
    [
      'segredos ocultos',
      { message: `token ${TOKEN} outro EAAabc123 pin ${PIN}` },
      'token [oculto] outro [oculto] pin [oculto]',
    ],
  ])('motivo da falha (ADR-023): %s', async (_nome, textos, motivo) => {
    servidor.rota = () => ({ status: 400, corpo: { error: { code: 100, ...textos } } });
    await expect(adaptador.registrarNumero(TOKEN, '5009', PIN)).rejects.toMatchObject({
      codigo: 100,
      motivo,
    });
    semSegredosNoLog();
  });

  it('erro com corpo que não é JSON ou sem envelope vira FalhaMeta sem código', async () => {
    for (const corpo of ['<html>erro</html>', { erro: 'outro' }, { error: { code: 'x' } }]) {
      servidor.rota = () => ({ status: 502, corpo });
      await expect(adaptador.pedirCodigo(TOKEN, '5009')).rejects.toMatchObject({
        codigo: null,
        subcodigo: null,
        statusHttp: 502,
      });
    }
  });

  it('2xx fora do formato (ou corpo ilegível) vira FalhaMeta com o status', async () => {
    for (const corpo of [{ sem: 'id' }, 'nao e json', '']) {
      servidor.rota = () => ({ status: 200, corpo });
      await expect(adaptador.lerBm(TOKEN, '9001')).rejects.toMatchObject({
        operacao: 'lerBm',
        codigo: null,
        subcodigo: null,
        statusHttp: 200,
      });
    }
    servidor.rota = () => ({ status: 200, corpo: { access_token: '' } });
    await expect(adaptador.trocarCodigoPorToken(CODIGO_OAUTH)).rejects.toBeInstanceOf(FalhaMeta);
    expect(registro.linhas.at(-1)).toEqual({
      nivel: 'warn',
      dados: { operacao: 'trocarCodigoPorToken', status: 200, duracaoMs: expect.any(Number) },
      mensagem: 'resposta da meta fora do formato',
    });
    semSegredosNoLog();
  });

  it('tempo esgotado vira FalhaMeta com status nulo e tempoEsgotado no log', async () => {
    servidor.rota = () => ({ status: 200, corpo: { id: '9001' }, atrasoMs: 1000 });
    const erro = await adaptador.lerBm(TOKEN, '9001').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(FalhaMeta);
    expect(erro).toMatchObject({
      operacao: 'lerBm',
      codigo: null,
      subcodigo: null,
      statusHttp: null,
    });
    expect(registro.linhas).toEqual([
      {
        nivel: 'warn',
        dados: { operacao: 'lerBm', duracaoMs: expect.any(Number), tempoEsgotado: true },
        mensagem: 'falha de rede na chamada a meta',
      },
    ]);
    semSegredosNoLog();
  });

  it('falha de rede vira FalhaMeta com status nulo', async () => {
    const semServidor = new MetaGraphAdaptador(
      opcoes({ urlBase: 'http://127.0.0.1:1', timeoutMs: 2000 }),
      registro,
    );
    await expect(semServidor.confirmarCodigo(TOKEN, '5009', DIGITOS_SMS)).rejects.toMatchObject({
      operacao: 'confirmarCodigo',
      statusHttp: null,
    });
    expect(registro.linhas[0]?.dados).toMatchObject({ tempoEsgotado: false });
    semSegredosNoLog();
  });

  it('erro de rede sem nome legível não é tratado como tempo esgotado', async () => {
    const busca = jest.spyOn(globalThis, 'fetch');
    busca.mockRejectedValueOnce('texto solto');
    busca.mockRejectedValueOnce({ name: 42 });
    busca.mockRejectedValueOnce(null);
    for (let vez = 0; vez < 3; vez += 1) {
      await expect(adaptador.lerBm(TOKEN, '9001')).rejects.toMatchObject({ statusHttp: null });
    }
    expect(registro.linhas.map((linha) => linha.dados['tempoEsgotado'])).toEqual([
      false,
      false,
      false,
    ]);
    expect(servidor.recebidas).toEqual([]);
  });

  it('sem credenciais (integração desativada) lança antes de chamar a Meta', async () => {
    const semId = new MetaGraphAdaptador(opcoes({ appId: null }), registro);
    const semSegredo = new MetaGraphAdaptador(opcoes({ appSecret: null }), registro);
    await expect(semId.trocarCodigoPorToken(CODIGO_OAUTH)).rejects.toThrow(
      'integracao com a meta desativada',
    );
    await expect(semSegredo.trocarCodigoPorToken(CODIGO_OAUTH)).rejects.toThrow(
      'integracao com a meta desativada',
    );
    await expect(semSegredo.lerBm(TOKEN, '9001')).rejects.toThrow(
      'integracao com a meta desativada',
    );
    await expect(semSegredo.lerBm(TOKEN, '9001')).rejects.not.toBeInstanceOf(FalhaMeta);
    expect(servidor.recebidas).toEqual([]);
    expect(registro.linhas).toEqual([]);
  });

  it('url base sem barra final também monta /{versao}/', async () => {
    const semBarra = new MetaGraphAdaptador(opcoes({ urlBase: url }), registro);
    servidor.rota = () => ({ status: 200, corpo: { id: '9001' } });
    await semBarra.lerBm(TOKEN, '9001');
    expect(servidor.recebidas[0]?.caminho).toBe(`/${VERSAO}/9001`);
  });
});
