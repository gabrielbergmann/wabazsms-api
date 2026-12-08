import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { PinoLogger } from 'nestjs-pino';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import type { AtivacaoVisao, BmVisao, WabaVisao } from '../aplicacao/casos-de-uso/visoes-meta';
import type { NumeroWaba } from '../dominio/conta-meta';
import { organizacaoAtiva, paraAtivacao, paraBm, paraNumero, paraWaba } from './mapeadores';
import { MetaWebhookControlador } from './meta-webhook.controlador';
import { MetaControlador } from './meta.controlador';
import {
  ativacaoEsquema,
  bmDetalheEsquema,
  conectarBmEsquema,
  conexaoMetaEsquema,
  idRecursoEsquema,
  listaNumerosEsquema,
  listarAtivacoesEsquema,
  listarWabasEsquema,
  paginaAtivacoesEsquema,
  pinAtivacaoEsquema,
  verificacaoWebhookEsquema,
} from './meta.esquemas';

const ORGANIZACAO_ID = '0193a3f2-f000-7000-8000-000000000001';
const USUARIO_ID = '0193a3f2-f000-7000-8000-000000000002';
const BM_ID = '0193a3f2-f000-7000-8000-000000000003';
const WABA_ID = '0193a3f2-f000-7000-8000-000000000004';
const ATIVACAO_ID = '0193a3f2-f000-7000-8000-000000000005';
const PEDIDO_ID = '0193a3f2-f000-7000-8000-000000000006';
const NUMERO_ID = '0193a3f2-f000-7000-8000-000000000007';

const USUARIO: UsuarioAutenticado = {
  usuarioId: USUARIO_ID,
  sessaoId: 's1',
  organizacaoId: ORGANIZACAO_ID,
  perfilPlataforma: null,
  segundoFatorVerificado: true,
  emailConfirmado: true,
  cadastroCompleto: true,
  doisFatoresAtivo: false,
  ip: '203.0.113.7',
  requestId: 'req-1',
};
const SEM_ORGANIZACAO: UsuarioAutenticado = { ...USUARIO, organizacaoId: null };

const D1 = new Date('2026-12-03T12:00:00.000Z');
const D2 = new Date('2026-12-03T12:05:00.000Z');

const BM: BmVisao = {
  id: BM_ID,
  metaBmId: '9001',
  nome: 'Loja',
  status: 'CONECTADA',
  limiteMensagens: 'TIER_1K',
  maxNumeros: 20,
  motivoReautorizacao: null,
  conectadaEm: D1,
  ultimaSincronizacaoEm: null,
  erroSincronizacao: null,
};

const WABA: WabaVisao = {
  id: WABA_ID,
  bmId: BM_ID,
  metaWabaId: '7001',
  nome: 'WABA Loja',
  saude: 'AVAILABLE',
  situacaoConta: 'NORMAL',
  limiteMensagens: 'TIER_1K',
  ultimoAlertaTipo: null,
  ultimoAlertaEm: null,
  sincronizadaEm: D2,
  disponivelParaAtivacao: true,
  motivoIndisponivel: null,
};

const NUMERO: NumeroWaba = {
  id: NUMERO_ID,
  organizacaoId: ORGANIZACAO_ID,
  wabaId: WABA_ID,
  metaNumeroId: '5001',
  waacId: 'waac-interno',
  numeroExibicao: '+55 11 98842-7301',
  nomeVerificado: 'Loja',
  statusNome: 'APPROVED',
  nomeSolicitado: null,
  decisaoNome: null,
  motivoRecusaNome: null,
  statusVerificacao: 'VERIFIED',
  status: 'CONNECTED',
  qualidade: 'GREEN',
  plataforma: 'CLOUD_API',
  vazao: 'STANDARD',
  saude: 'AVAILABLE',
  limiteMensagens: 'TIER_1K',
  sincronizadoEm: D2,
};

const ATIVACAO: AtivacaoVisao = {
  id: ATIVACAO_ID,
  pedidoId: PEDIDO_ID,
  wabaId: WABA_ID,
  nomeExibicao: 'Loja',
  numeroTelefone: '+5511988427301',
  etapa: 'CODIGO_SOLICITADO',
  status: 'EM_ANDAMENTO',
  temPin: true,
  erro: null,
  etapas: {
    numeroAdicionadoEm: D1,
    codigoSolicitadoEm: D2,
    codigoRecebidoEm: null,
    codigoConfirmadoEm: null,
    registradoEm: null,
    falhouEm: null,
  },
  criadoEm: D1,
  atualizadoEm: D2,
};

/** Caso de uso falso: `executar` é um mock com o retorno dado. */
function casoDeUso(retorno?: unknown) {
  return {
    executar: jest.fn<(entrada?: unknown) => Promise<unknown>>().mockResolvedValue(retorno),
  };
}

/** Caso de uso síncrono falso (configuração e verificação do webhook). */
function casoDeUsoSincrono(retorno: unknown) {
  return { executar: jest.fn<(entrada?: unknown) => unknown>().mockReturnValue(retorno) };
}

/** Passa o falso no lugar do caso de uso real (o construtor só usa `executar`). */
function como(valor: unknown): never {
  return valor as never;
}

function montarCasos() {
  return {
    obterConfiguracao: casoDeUsoSincrono({
      habilitado: true,
      appId: '111222333',
      configId: '444',
      graphVersao: 'v21.0',
      embeddedSignupVersao: 'v3',
    }),
    conectarBm: casoDeUso({ bm: BM, waba: WABA, reautorizada: false }),
    listarBms: casoDeUso([BM]),
    obterBm: casoDeUso({ ...BM, wabas: [WABA] }),
    solicitarSincronizacao: casoDeUso({ sincronizacaoSolicitadaEm: D2 }),
    desconectarBm: casoDeUso({ desconectadaEm: D2, aviso: 'Token apagado.' }),
    listarWabas: casoDeUso([WABA]),
    listarNumeros: casoDeUso([NUMERO]),
    listarAtivacoes: casoDeUso({ itens: [ATIVACAO], total: 1, pagina: 1, tamanho: 20 }),
    obterAtivacao: casoDeUso(ATIVACAO),
    verPin: casoDeUso({ pin: '004821', aviso: 'Guarde o PIN.' }),
  };
}
type Casos = ReturnType<typeof montarCasos>;

function controlador(casos: Casos): MetaControlador {
  return new MetaControlador(
    como(casos.obterConfiguracao),
    como(casos.conectarBm),
    como(casos.listarBms),
    como(casos.obterBm),
    como(casos.solicitarSincronizacao),
    como(casos.desconectarBm),
    como(casos.listarWabas),
    como(casos.listarNumeros),
    como(casos.listarAtivacoes),
    como(casos.obterAtivacao),
    como(casos.verPin),
  );
}

const BM_ISO = {
  ...BM,
  conectadaEm: '2026-12-03T12:00:00.000Z',
  ultimaSincronizacaoEm: null,
};
const WABA_ISO = { ...WABA, ultimoAlertaEm: null, sincronizadaEm: '2026-12-03T12:05:00.000Z' };

describe('MetaControlador', () => {
  let casos: Casos;

  beforeEach(() => {
    casos = montarCasos();
  });

  it('configuração: ids públicos do app, sem organização ativa', () => {
    expect(controlador(casos).configuracao()).toEqual({
      habilitado: true,
      appId: '111222333',
      configId: '444',
      graphVersao: 'v21.0',
      embeddedSignupVersao: 'v3',
    });
  });

  it('conecta a BM com organização ativa, ip e rastreio; datas viram ISO', async () => {
    const resposta = await controlador(casos).conectar(
      { codigo: 'codigo-oauth', metaBmId: '9001', metaWabaId: '7001' },
      USUARIO,
    );
    expect(casos.conectarBm.executar).toHaveBeenCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: USUARIO_ID,
      codigo: 'codigo-oauth',
      metaBmId: '9001',
      metaWabaId: '7001',
      metaNumeroTelefoneId: null,
      ip: '203.0.113.7',
      rastreio: 'req-1',
    });
    expect(resposta).toEqual({ bm: BM_ISO, waba: WABA_ISO, reautorizada: false });
    expect(conexaoMetaEsquema.safeParse(resposta).success).toBe(true);

    await controlador(casos).conectar(
      { codigo: 'c', metaBmId: '9001', metaWabaId: '7001', metaNumeroTelefoneId: '5001' },
      USUARIO,
    );
    expect(casos.conectarBm.executar).toHaveBeenLastCalledWith(
      expect.objectContaining({ metaNumeroTelefoneId: '5001' }),
    );
  });

  it('lista e obtém BMs, pede sincronização e desconecta pela organização ativa', async () => {
    const meta = controlador(casos);
    expect(await meta.listarBmsDaOrganizacao(USUARIO)).toEqual({ itens: [BM_ISO] });
    expect(casos.listarBms.executar).toHaveBeenCalledWith({ organizacaoId: ORGANIZACAO_ID });

    const detalhe = await meta.obterBmDaOrganizacao({ id: BM_ID }, USUARIO);
    expect(detalhe).toEqual({ ...BM_ISO, wabas: [WABA_ISO] });
    expect(bmDetalheEsquema.safeParse(detalhe).success).toBe(true);
    expect(casos.obterBm.executar).toHaveBeenCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      bmId: BM_ID,
    });

    expect(await meta.sincronizar({ id: BM_ID }, USUARIO)).toEqual({
      sincronizacaoSolicitadaEm: '2026-12-03T12:05:00.000Z',
    });
    expect(casos.solicitarSincronizacao.executar).toHaveBeenCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      bmId: BM_ID,
    });

    expect(await meta.desconectar({ id: BM_ID }, USUARIO)).toEqual({
      desconectadaEm: '2026-12-03T12:05:00.000Z',
      aviso: 'Token apagado.',
    });
    expect(casos.desconectarBm.executar).toHaveBeenCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      bmId: BM_ID,
      usuarioId: USUARIO_ID,
      ip: '203.0.113.7',
      rastreio: 'req-1',
    });
  });

  it('lista WABAs com e sem o filtro de disponibilidade e os números da WABA', async () => {
    const meta = controlador(casos);
    expect(await meta.listarWabasDaOrganizacao({}, USUARIO)).toEqual({ itens: [WABA_ISO] });
    expect(casos.listarWabas.executar).toHaveBeenLastCalledWith({ organizacaoId: ORGANIZACAO_ID });
    await meta.listarWabasDaOrganizacao({ disponivelParaAtivacao: false }, USUARIO);
    expect(casos.listarWabas.executar).toHaveBeenLastCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      disponivelParaAtivacao: false,
    });

    const numeros = await meta.listarNumerosDaWaba({ id: WABA_ID }, USUARIO);
    expect(casos.listarNumeros.executar).toHaveBeenCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      wabaId: WABA_ID,
    });
    expect(listaNumerosEsquema.safeParse(numeros).success).toBe(true);
    expect(numeros.itens[0]).not.toHaveProperty('waacId');
    expect(numeros.itens[0]).not.toHaveProperty('organizacaoId');
  });

  it('lista ativações com paginação e filtros opcionais, obtém uma e mostra o PIN', async () => {
    const meta = controlador(casos);
    const pagina = await meta.listarAtivacoesDaOrganizacao({ pagina: 1, tamanho: 20 }, USUARIO);
    expect(casos.listarAtivacoes.executar).toHaveBeenLastCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      pagina: 1,
      tamanho: 20,
    });
    expect(pagina).toMatchObject({ total: 1, pagina: 1, tamanho: 20 });
    expect(paginaAtivacoesEsquema.safeParse(pagina).success).toBe(true);
    await meta.listarAtivacoesDaOrganizacao(
      { pagina: 2, tamanho: 5, pedidoId: PEDIDO_ID, status: 'FALHOU' },
      USUARIO,
    );
    expect(casos.listarAtivacoes.executar).toHaveBeenLastCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      pagina: 2,
      tamanho: 5,
      pedidoId: PEDIDO_ID,
      status: 'FALHOU',
    });

    const ativacao = await meta.obterAtivacaoDaOrganizacao({ id: ATIVACAO_ID }, USUARIO);
    expect(casos.obterAtivacao.executar).toHaveBeenCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      ativacaoId: ATIVACAO_ID,
    });
    expect(ativacaoEsquema.safeParse(ativacao).success).toBe(true);
    expect(ativacao).not.toHaveProperty('pin');

    const pin = await meta.pin({ id: ATIVACAO_ID }, USUARIO);
    expect(pin).toEqual({ pin: '004821', aviso: 'Guarde o PIN.' });
    expect(pinAtivacaoEsquema.safeParse(pin).success).toBe(true);
    expect(casos.verPin.executar).toHaveBeenCalledWith({
      organizacaoId: ORGANIZACAO_ID,
      ativacaoId: ATIVACAO_ID,
      usuarioId: USUARIO_ID,
      ip: '203.0.113.7',
      rastreio: 'req-1',
    });
  });

  it('sem organização ativa toda rota da organização recusa com META_SEM_ORGANIZACAO_ATIVA', async () => {
    const meta = controlador(casos);
    const id = { id: BM_ID };
    const chamadas: (() => Promise<unknown>)[] = [
      () => meta.conectar({ codigo: 'c', metaBmId: '1', metaWabaId: '2' }, SEM_ORGANIZACAO),
      () => meta.listarBmsDaOrganizacao(SEM_ORGANIZACAO),
      () => meta.obterBmDaOrganizacao(id, SEM_ORGANIZACAO),
      () => meta.sincronizar(id, SEM_ORGANIZACAO),
      () => meta.desconectar(id, SEM_ORGANIZACAO),
      () => meta.listarWabasDaOrganizacao({}, SEM_ORGANIZACAO),
      () => meta.listarNumerosDaWaba(id, SEM_ORGANIZACAO),
      () => meta.listarAtivacoesDaOrganizacao({ pagina: 1, tamanho: 20 }, SEM_ORGANIZACAO),
      () => meta.obterAtivacaoDaOrganizacao(id, SEM_ORGANIZACAO),
      () => meta.pin(id, SEM_ORGANIZACAO),
    ];
    for (const chamar of chamadas) {
      await expect(chamar()).rejects.toMatchObject({
        codigo: 'META_SEM_ORGANIZACAO_ATIVA',
        tipo: 'PROIBIDO',
      });
    }
    for (const caso of Object.values(casos)) expect(caso.executar).not.toHaveBeenCalled();
  });
});

describe('MetaWebhookControlador', () => {
  let verificar: ReturnType<typeof casoDeUsoSincrono>;
  let receber: ReturnType<typeof casoDeUso>;
  let logger: PinoLogger;
  let webhook: MetaWebhookControlador;

  function requisicao(corpo: unknown, bruto: string | null): RawBodyRequest<Request> {
    const req = Object.assign(Object.create(null) as RawBodyRequest<Request>, { body: corpo });
    if (bruto !== null) req.rawBody = Buffer.from(bruto);
    return req;
  }

  beforeEach(() => {
    verificar = casoDeUsoSincrono('desafio-123');
    receber = casoDeUso('ENFILEIRADO');
    logger = new PinoLogger({ pinoHttp: { level: 'silent' } });
    webhook = new MetaWebhookControlador(como(verificar), como(receber), logger);
  });

  it('GET passa hub.mode, hub.verify_token e hub.challenge e devolve o desafio', () => {
    expect(
      webhook.verificarAssinatura({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'token-verificacao',
        'hub.challenge': 'desafio-123',
        extra: 'ignorado',
      }),
    ).toBe('desafio-123');
    expect(verificar.executar).toHaveBeenCalledWith({
      modo: 'subscribe',
      token: 'token-verificacao',
      desafio: 'desafio-123',
    });
  });

  it('GET com consulta inválida passa os campos ausentes', () => {
    for (const consulta of [
      { 'hub.mode': ['a', 'b'] },
      { 'hub.challenge': 'x'.repeat(513) },
      null,
      'texto',
    ]) {
      verificar.executar.mockClear();
      webhook.verificarAssinatura(consulta);
      expect(verificar.executar).toHaveBeenCalledWith({
        modo: undefined,
        token: undefined,
        desafio: undefined,
      });
    }
    webhook.verificarAssinatura({});
    expect(verificar.executar).toHaveBeenLastCalledWith({
      modo: undefined,
      token: undefined,
      desafio: undefined,
    });
  });

  it('POST passa o corpo bruto, o cabeçalho e o corpo; devolve { recebido: true }', async () => {
    const info = jest.spyOn(logger, 'info');
    const corpo = { object: 'whatsapp_business_account', entry: [] };
    const bruto = JSON.stringify(corpo);
    expect(await webhook.receberEntrega(requisicao(corpo, bruto), 'sha256=abc')).toEqual({
      recebido: true,
    });
    expect(receber.executar).toHaveBeenCalledWith({
      corpoBruto: Buffer.from(bruto),
      cabecalhoAssinatura: 'sha256=abc',
      corpo,
    });
    expect(info).toHaveBeenCalledWith({ resultado: 'ENFILEIRADO' }, 'webhook da meta recebido');
  });

  it('POST sem corpo bruto passa null e sem cabeçalho passa undefined', async () => {
    expect(await webhook.receberEntrega(requisicao({ a: 1 }, null), undefined)).toEqual({
      recebido: true,
    });
    expect(receber.executar).toHaveBeenCalledWith({
      corpoBruto: null,
      cabecalhoAssinatura: undefined,
      corpo: { a: 1 },
    });
  });

  it('POST propaga o erro do caso de uso (assinatura inválida, integração desativada)', async () => {
    const recusa = new ErroDominio({
      codigo: 'META_WEBHOOK_ASSINATURA_INVALIDA',
      tipo: 'NAO_AUTENTICADO',
      mensagemUsuario: 'x',
    });
    receber.executar.mockRejectedValueOnce(recusa);
    await expect(webhook.receberEntrega(requisicao({}, '{}'), 'sha256=0')).rejects.toBe(recusa);
  });
});

describe('mapeadores', () => {
  it('organizacaoAtiva devolve a organização ou lança META_SEM_ORGANIZACAO_ATIVA', () => {
    expect(organizacaoAtiva(USUARIO)).toBe(ORGANIZACAO_ID);
    expect(() => organizacaoAtiva(SEM_ORGANIZACAO)).toThrow(ErroDominio);
    try {
      organizacaoAtiva(SEM_ORGANIZACAO);
    } catch (erro) {
      expect(erro).toMatchObject({ codigo: 'META_SEM_ORGANIZACAO_ATIVA' });
    }
  });

  it('paraBm e paraWaba convertem as datas (nulas ou não) em ISO', () => {
    expect(paraBm(BM)).toEqual(BM_ISO);
    expect(paraBm({ ...BM, ultimaSincronizacaoEm: D2 }).ultimaSincronizacaoEm).toBe(
      '2026-12-03T12:05:00.000Z',
    );
    expect(paraWaba(WABA)).toEqual(WABA_ISO);
    expect(paraWaba({ ...WABA, ultimoAlertaEm: D1, sincronizadaEm: null })).toMatchObject({
      ultimoAlertaEm: '2026-12-03T12:00:00.000Z',
      sincronizadaEm: null,
    });
  });

  it('paraNumero copia só os campos do contrato', () => {
    const resposta = paraNumero(NUMERO);
    expect(Object.keys(resposta).sort()).toEqual(
      Object.keys(NUMERO)
        .filter((campo) => !['organizacaoId', 'wabaId', 'waacId'].includes(campo))
        .sort(),
    );
    expect(resposta).toMatchObject({
      id: NUMERO_ID,
      metaNumeroId: '5001',
      vazao: 'STANDARD',
      sincronizadoEm: '2026-12-03T12:05:00.000Z',
    });
  });

  it('paraAtivacao converte as etapas, a criação e a atualização', () => {
    expect(paraAtivacao(ATIVACAO)).toEqual({
      ...ATIVACAO,
      etapas: {
        numeroAdicionadoEm: '2026-12-03T12:00:00.000Z',
        codigoSolicitadoEm: '2026-12-03T12:05:00.000Z',
        codigoRecebidoEm: null,
        codigoConfirmadoEm: null,
        registradoEm: null,
        falhouEm: null,
      },
      criadoEm: '2026-12-03T12:00:00.000Z',
      atualizadoEm: '2026-12-03T12:05:00.000Z',
    });
    const todas = paraAtivacao({
      ...ATIVACAO,
      status: 'FALHOU',
      erro: { codigo: 'META_X', mensagem: 'm' },
      etapas: {
        numeroAdicionadoEm: D1,
        codigoSolicitadoEm: D1,
        codigoRecebidoEm: D1,
        codigoConfirmadoEm: D1,
        registradoEm: D1,
        falhouEm: D2,
      },
    });
    expect(Object.values(todas.etapas).every((data) => typeof data === 'string')).toBe(true);
    expect(ativacaoEsquema.safeParse(todas).success).toBe(true);
  });
});

describe('esquemas da apresentação', () => {
  it('conexão: entrada estrita, ids só com dígitos, número opcional', () => {
    const valida = { codigo: 'abc', metaBmId: '9001', metaWabaId: '7001' };
    expect(conectarBmEsquema.safeParse(valida).success).toBe(true);
    expect(conectarBmEsquema.safeParse({ ...valida, metaNumeroTelefoneId: '5001' }).success).toBe(
      true,
    );
    for (const invalida of [
      { ...valida, extra: 1 },
      { ...valida, codigo: '' },
      { ...valida, codigo: 'x'.repeat(2049) },
      { ...valida, metaBmId: 'abc' },
      { ...valida, metaBmId: '12a' },
      { ...valida, metaBmId: '' },
      { ...valida, metaWabaId: '1'.repeat(33) },
      { ...valida, metaNumeroTelefoneId: '-1' },
      { metaBmId: '9001', metaWabaId: '7001' },
    ]) {
      expect(conectarBmEsquema.safeParse(invalida).success).toBe(false);
    }
    expect(
      conectarBmEsquema.safeParse({ ...valida, metaBmId: 'x' }).error?.issues[0]?.message,
    ).toBe('Use só os dígitos do id da Meta.');
  });

  it('id do recurso é UUID', () => {
    expect(idRecursoEsquema.safeParse({ id: BM_ID }).success).toBe(true);
    expect(idRecursoEsquema.safeParse({ id: '123' }).success).toBe(false);
  });

  it('disponivelParaAtivacao aceita só "true" e "false"', () => {
    expect(listarWabasEsquema.parse({ disponivelParaAtivacao: 'true' })).toEqual({
      disponivelParaAtivacao: true,
    });
    expect(listarWabasEsquema.parse({ disponivelParaAtivacao: 'false' })).toEqual({
      disponivelParaAtivacao: false,
    });
    expect(listarWabasEsquema.parse({})).toEqual({});
    for (const valor of ['1', 'TRUE', 'sim', true]) {
      expect(listarWabasEsquema.safeParse({ disponivelParaAtivacao: valor }).success).toBe(false);
    }
  });

  it('paginação das ativações com padrão, limites e filtros', () => {
    expect(listarAtivacoesEsquema.parse({})).toEqual({ pagina: 1, tamanho: 20 });
    expect(
      listarAtivacoesEsquema.parse({
        pagina: '3',
        tamanho: '100',
        pedidoId: PEDIDO_ID,
        status: 'CONCLUIDA',
      }),
    ).toEqual({ pagina: 3, tamanho: 100, pedidoId: PEDIDO_ID, status: 'CONCLUIDA' });
    for (const invalida of [
      { pagina: '0' },
      { pagina: '1.5' },
      { tamanho: '0' },
      { tamanho: '101' },
      { pedidoId: 'x' },
      { status: 'OUTRO' },
    ]) {
      expect(listarAtivacoesEsquema.safeParse(invalida).success).toBe(false);
    }
  });

  it('verificação do webhook: campos opcionais e desafio até 512 caracteres', () => {
    expect(verificacaoWebhookEsquema.parse({})).toEqual({});
    expect(verificacaoWebhookEsquema.safeParse({ 'hub.challenge': 'x'.repeat(512) }).success).toBe(
      true,
    );
    expect(verificacaoWebhookEsquema.safeParse({ 'hub.challenge': 'x'.repeat(513) }).success).toBe(
      false,
    );
  });

  it('PIN de resposta tem seis dígitos', () => {
    expect(pinAtivacaoEsquema.safeParse({ pin: '000042', aviso: 'a' }).success).toBe(true);
    expect(pinAtivacaoEsquema.safeParse({ pin: '42', aviso: 'a' }).success).toBe(false);
  });
});
