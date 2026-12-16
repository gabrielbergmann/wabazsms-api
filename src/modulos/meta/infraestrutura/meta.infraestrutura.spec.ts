import { UnrecoverableError } from 'bullmq';
import { describe, expect, it, jest } from '@jest/globals';
import cripto, { createHash, createHmac } from 'node:crypto';
import { PinoLogger } from 'nestjs-pino';
import { NotificadorMetaAdaptador } from './adaptadores/notificador-meta.adaptador';
import { PedidosConsultaAdaptador } from './adaptadores/pedidos-consulta.adaptador';
import {
  EVENTO_PEDIDO_CANCELADO,
  EVENTO_PEDIDO_CODIGO_RECEBIDO,
  EVENTO_PEDIDO_CONCLUIDO,
  EVENTO_PEDIDO_EXPIRADO,
  EVENTO_PEDIDO_NUMERO_OBTIDO,
  OuvintesPedidosMeta,
} from './eventos/ouvintes-pedidos';
import { AgendadorMetaBullmq, type FilaMeta } from './filas/agendador-meta.bullmq';
import { lerEnvelopeWebhookMeta } from './filas/envelope-webhook-meta';
import {
  FILA_META_ATIVACAO,
  FILA_META_SINCRONIZACAO,
  FILA_META_WEBHOOKS,
  TAREFA_AGENDAR_SINCRONIZACOES,
  TAREFA_AVANCAR_ATIVACAO,
  TAREFA_PROCESSAR_WEBHOOK,
  TAREFA_SINCRONIZAR_BM,
  TAREFA_VARRER_ATIVACOES,
} from './filas/filas-meta';
import {
  AgendadorRotinasMeta,
  AtivacaoMetaProcessador,
  type FilaComAgendador,
  SincronizacaoMetaProcessador,
  WebhooksMetaProcessador,
} from './filas/meta.processadores';
import { AssinaturaWebhookMetaCripto } from './seguranca/assinatura-webhook-meta.cripto';
import { GeradorPinCripto } from './seguranca/gerador-pin.cripto';

const logger = (): PinoLogger => new PinoLogger({ pinoHttp: { level: 'silent' } });

/** Caso de uso falso: `executar` é um mock com o retorno dado. */
function casoDeUso(retorno?: unknown) {
  return {
    executar: jest.fn<(entrada?: unknown) => Promise<unknown>>().mockResolvedValue(retorno),
  };
}

/** Passa o falso no lugar do caso de uso real (o construtor só usa `executar`). */
function como(valor: unknown): never {
  return valor as never;
}

const ORGANIZACAO_ID = '0193a3f2-e000-7000-8000-000000000001';
const USUARIO_ID = '0193a3f2-e000-7000-8000-000000000002';
const PEDIDO_ID = '0193a3f2-e000-7000-8000-000000000003';
const ATIVACAO_ID = '0193a3f2-e000-7000-8000-000000000004';
const BM_ID = '0193a3f2-e000-7000-8000-000000000005';

describe('AssinaturaWebhookMetaCripto', () => {
  const SEGREDO = 'app-secret-de-teste';
  const corpo = Buffer.from('{"object":"whatsapp_business_account","entry":[]}');
  const hex = createHmac('sha256', SEGREDO).update(corpo).digest('hex');

  it('confere o X-Hub-Signature-256 do corpo bruto (hex em minúsculas ou maiúsculas)', () => {
    const assinatura = new AssinaturaWebhookMetaCripto(SEGREDO);
    expect(assinatura.confere(corpo, `sha256=${hex}`)).toBe(true);
    expect(assinatura.confere(corpo, `sha256=${hex.toUpperCase()}`)).toBe(true);
  });

  it('recusa sem prefixo, hex inválido, tamanho errado, outra assinatura ou corpo alterado', () => {
    const assinatura = new AssinaturaWebhookMetaCripto(SEGREDO);
    const outra = createHmac('sha256', 'outro').update(corpo).digest('hex');
    for (const cabecalho of [
      undefined,
      '',
      hex,
      `sha1=${hex}`,
      'sha256=',
      `sha256=${'z'.repeat(64)}`,
      `sha256=${hex.slice(0, 62)}`,
      `sha256=${hex}00`,
      `sha256=${outra}`,
    ]) {
      expect(assinatura.confere(corpo, cabecalho)).toBe(false);
    }
    expect(assinatura.confere(Buffer.from('{}'), `sha256=${hex}`)).toBe(false);
  });

  it('sem app secret (integração desativada) nada confere', () => {
    expect(new AssinaturaWebhookMetaCripto(null).confere(corpo, `sha256=${hex}`)).toBe(false);
  });

  it('resumo é o SHA-256 hex do corpo bruto', () => {
    const assinatura = new AssinaturaWebhookMetaCripto(null);
    expect(assinatura.resumo(corpo)).toBe(createHash('sha256').update(corpo).digest('hex'));
    expect(assinatura.resumo(corpo)).toMatch(/^[0-9a-f]{64}$/);
    expect(assinatura.resumo(Buffer.from('a'))).not.toBe(assinatura.resumo(corpo));
  });

  it('tokenConfere compara o token de verificação, inclusive com tamanhos diferentes', () => {
    const assinatura = new AssinaturaWebhookMetaCripto(SEGREDO);
    expect(assinatura.tokenConfere('token-verificacao', 'token-verificacao')).toBe(true);
    expect(assinatura.tokenConfere('token-verificacao', 'token-verificacaO')).toBe(false);
    expect(assinatura.tokenConfere('curto', 'token-verificacao')).toBe(false);
    expect(assinatura.tokenConfere('', 'token-verificacao')).toBe(false);
  });
});

describe('GeradorPinCripto', () => {
  it('gera sempre seis dígitos', () => {
    const gerador = new GeradorPinCripto();
    const pins = Array.from({ length: 500 }, () => gerador.gerar());
    for (const pin of pins) expect(pin).toMatch(/^\d{6}$/);
    expect(new Set(pins).size).toBeGreaterThan(1);
  });

  it('completa com zeros à esquerda e usa o intervalo [0, 1.000.000)', () => {
    const sorteio = jest.spyOn(cripto, 'randomInt');
    sorteio.mockImplementationOnce(() => 42);
    sorteio.mockImplementationOnce(() => 0);
    sorteio.mockImplementationOnce(() => 999_999);
    const gerador = new GeradorPinCripto();
    expect([gerador.gerar(), gerador.gerar(), gerador.gerar()]).toEqual([
      '000042',
      '000000',
      '999999',
    ]);
    expect(sorteio.mock.calls[0]).toEqual([0, 1_000_000]);
  });
});

describe('lerEnvelopeWebhookMeta', () => {
  const envelope = (changes: unknown[], id = '7001') => ({
    object: 'whatsapp_business_account',
    entry: [{ id, time: 1, changes }],
  });

  it('account_update com waba_ban_state em lista, em texto, ausente e evento sem banimento', () => {
    expect(
      lerEnvelopeWebhookMeta(
        envelope([
          {
            field: 'account_update',
            value: { event: 'DISABLED_UPDATE', ban_info: { waba_ban_state: ['DISABLE'] } },
          },
          {
            field: 'account_update',
            value: {
              event: 'DISABLED_UPDATE',
              ban_info: { waba_ban_state: 'SCHEDULE_FOR_DISABLE' },
            },
          },
          { field: 'account_update', value: { event: 'X', ban_info: { waba_ban_state: [] } } },
          { field: 'account_update', value: { event: 'X', ban_info: null } },
          { field: 'account_update', value: { event: 'PARTNER_REMOVED' } },
        ]),
      ),
    ).toEqual([
      {
        campo: 'account_update',
        metaWabaId: '7001',
        evento: 'DISABLED_UPDATE',
        estadoBanimento: 'DISABLE',
      },
      {
        campo: 'account_update',
        metaWabaId: '7001',
        evento: 'DISABLED_UPDATE',
        estadoBanimento: 'SCHEDULE_FOR_DISABLE',
      },
      { campo: 'account_update', metaWabaId: '7001', evento: 'X', estadoBanimento: null },
      { campo: 'account_update', metaWabaId: '7001', evento: 'X', estadoBanimento: null },
      {
        campo: 'account_update',
        metaWabaId: '7001',
        evento: 'PARTNER_REMOVED',
        estadoBanimento: null,
      },
    ]);
  });

  it('phone_number_name_update com e sem os campos opcionais', () => {
    expect(
      lerEnvelopeWebhookMeta(
        envelope([
          {
            field: 'phone_number_name_update',
            value: {
              display_phone_number: '5511988427301',
              requested_verified_name: 'Loja',
              decision: 'REJECTED',
              rejection_reason: 'NAME_FORMAT_UNACCEPTABLE',
            },
          },
          {
            field: 'phone_number_name_update',
            value: { display_phone_number: '5511988427301', decision: null },
          },
        ]),
      ),
    ).toEqual([
      {
        campo: 'phone_number_name_update',
        metaWabaId: '7001',
        numeroExibicao: '5511988427301',
        nomeSolicitado: 'Loja',
        decisao: 'REJECTED',
        motivoRecusa: 'NAME_FORMAT_UNACCEPTABLE',
      },
      {
        campo: 'phone_number_name_update',
        metaWabaId: '7001',
        numeroExibicao: '5511988427301',
        nomeSolicitado: null,
        decisao: null,
        motivoRecusa: null,
      },
    ]);
  });

  it('phone_number_quality_update e business_capability_update', () => {
    expect(
      lerEnvelopeWebhookMeta(
        envelope([
          {
            field: 'phone_number_quality_update',
            value: {
              display_phone_number: '5511988427301',
              event: 'UPGRADE',
              max_daily_conversations_per_business: 'TIER_10K',
            },
          },
          {
            field: 'business_capability_update',
            value: {
              max_daily_conversations_per_business: 'TIER_1K',
              max_phone_numbers_per_business: 20,
            },
          },
          { field: 'business_capability_update', value: { max_phone_numbers_per_waba: 4 } },
          { field: 'business_capability_update', value: {} },
        ]),
      ),
    ).toEqual([
      {
        campo: 'phone_number_quality_update',
        metaWabaId: '7001',
        numeroExibicao: '5511988427301',
        limite: 'TIER_10K',
      },
      {
        campo: 'business_capability_update',
        metaWabaId: '7001',
        limite: 'TIER_1K',
        maxNumeros: 20,
      },
      { campo: 'business_capability_update', metaWabaId: '7001', limite: null, maxNumeros: 4 },
      { campo: 'business_capability_update', metaWabaId: '7001', limite: null, maxNumeros: null },
    ]);
  });

  it('account_alerts com alert_type direto, dentro de alert_info ou ausente', () => {
    expect(
      lerEnvelopeWebhookMeta(
        envelope([
          { field: 'account_alerts', value: { alert_type: 'OBA_APPROVED' } },
          {
            field: 'account_alerts',
            value: { alert_info: { alert_type: 'INCREASED_CAPABILITY' } },
          },
          { field: 'account_alerts', value: { alert_info: null } },
        ]),
      ),
    ).toEqual([
      { campo: 'account_alerts', metaWabaId: '7001', tipoAlerta: 'OBA_APPROVED' },
      { campo: 'account_alerts', metaWabaId: '7001', tipoAlerta: 'INCREASED_CAPABILITY' },
      { campo: 'account_alerts', metaWabaId: '7001', tipoAlerta: null },
    ]);
  });

  it('obrigatório fora do formato vira `outro`; opcional fora do formato vira nulo', () => {
    const fora = [
      { field: 'account_update', value: { ban_info: {} } },
      { field: 'phone_number_name_update', value: { decision: 'APPROVED' } },
      { field: 'phone_number_quality_update', value: null },
      { field: 'messages', value: { qualquer: true } },
    ];
    expect(lerEnvelopeWebhookMeta(envelope(fora))).toEqual(
      fora.map((mudanca) => ({ campo: 'outro', metaWabaId: '7001', nome: mudanca.field })),
    );
    expect(
      lerEnvelopeWebhookMeta(
        envelope([
          {
            field: 'account_update',
            value: { event: 'DISABLED_UPDATE', ban_info: { waba_ban_state: 3 } },
          },
          { field: 'account_update', value: { event: 'PARTNER_REMOVED', ban_info: 'x' } },
          {
            field: 'business_capability_update',
            value: {
              max_daily_conversations_per_business: 'TIER_2K',
              max_phone_numbers_per_waba: -1,
            },
          },
          { field: 'business_capability_update', value: { max_phone_numbers_per_business: 2.5 } },
          { field: 'account_alerts', value: { alert_type: 5, alert_info: null } },
        ]),
      ),
    ).toEqual([
      {
        campo: 'account_update',
        metaWabaId: '7001',
        evento: 'DISABLED_UPDATE',
        estadoBanimento: null,
      },
      {
        campo: 'account_update',
        metaWabaId: '7001',
        evento: 'PARTNER_REMOVED',
        estadoBanimento: null,
      },
      {
        campo: 'business_capability_update',
        metaWabaId: '7001',
        limite: 'TIER_2K',
        maxNumeros: null,
      },
      { campo: 'business_capability_update', metaWabaId: '7001', limite: null, maxNumeros: null },
      { campo: 'account_alerts', metaWabaId: '7001', tipoAlerta: null },
    ]);
  });

  it('entry ou change fora do formato é descartada sozinha, sem levar as outras', () => {
    expect(
      lerEnvelopeWebhookMeta({
        object: 'whatsapp_business_account',
        entry: [
          { id: '' },
          null,
          {
            id: '7001',
            changes: [
              { value: 1 },
              'texto',
              { field: 'account_alerts', value: { alert_type: 'A' } },
            ],
          },
        ],
      }),
    ).toEqual([{ campo: 'account_alerts', metaWabaId: '7001', tipoAlerta: 'A' }]);
  });

  it('várias entry viram uma lista só; entry sem changes não gera nada', () => {
    expect(
      lerEnvelopeWebhookMeta({
        object: 'whatsapp_business_account',
        entry: [
          { id: '7001', changes: [{ field: 'account_alerts', value: { alert_type: 'A' } }] },
          { id: '7002' },
          {
            id: '7003',
            changes: [
              { field: 'account_alerts', value: { alert_type: 'B' } },
              { field: 'account_update', value: { event: 'C' } },
            ],
          },
        ],
      }).map((alteracao) => alteracao.metaWabaId),
    ).toEqual(['7001', '7003', '7003']);
  });

  it('object diferente e corpo inválido dão lista vazia', () => {
    for (const corpo of [
      { object: 'page', entry: [{ id: '1', changes: [] }] },
      { object: 'whatsapp_business_account' },
      { object: 'whatsapp_business_account', entry: [{ id: '' }] },
      { object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ value: 1 }] }] },
      null,
      'texto',
      [],
    ]) {
      expect(lerEnvelopeWebhookMeta(corpo)).toEqual([]);
    }
  });
});

describe('AgendadorMetaBullmq', () => {
  class FilaFalsa implements FilaMeta {
    readonly adicionados: [string, Record<string, unknown>, Record<string, unknown>][] = [];

    add(nome: string, dados: Record<string, unknown>, opcoes: Record<string, unknown>) {
      this.adicionados.push([nome, dados, opcoes]);
      return Promise.resolve(null);
    }
  }

  function montar() {
    const filas = {
      sincronizacao: new FilaFalsa(),
      ativacao: new FilaFalsa(),
      webhooks: new FilaFalsa(),
    };
    const agendador = new AgendadorMetaBullmq(filas.sincronizacao, filas.ativacao, filas.webhooks);
    return { filas, agendador };
  }

  it('sincronização da BM: jobId determinístico, 3 tentativas exponenciais e sem retenção', async () => {
    const { filas, agendador } = montar();
    await agendador.sincronizarBm(BM_ID);
    expect(filas.sincronizacao.adicionados).toEqual([
      [
        TAREFA_SINCRONIZAR_BM,
        { bmId: BM_ID },
        {
          jobId: `sincronizar-bm-${BM_ID}`,
          attempts: 3,
          backoff: { type: 'exponential', delay: 30_000 },
          removeOnComplete: true,
          removeOnFail: true,
        },
      ],
    ]);
    expect(filas.ativacao.adicionados).toEqual([]);
    expect(filas.webhooks.adicionados).toEqual([]);
  });

  it('sincronização depois da ativação: jobId próprio, não absorvido pela da BM', async () => {
    const { filas, agendador } = montar();
    await agendador.sincronizarBm(BM_ID, ATIVACAO_ID);
    expect(
      filas.sincronizacao.adicionados.map(([, dados, opcoes]) => [dados, opcoes['jobId']]),
    ).toEqual([[{ bmId: BM_ID }, `sincronizar-bm-${BM_ID}-${ATIVACAO_ID}`]]);
  });

  it('avanço da ativação: jobId por etapa, atraso nunca negativo e sem retenção', async () => {
    const { filas, agendador } = montar();
    await agendador.avancarAtivacao(ATIVACAO_ID, 'NUMERO_ADICIONADO', 5000);
    await agendador.avancarAtivacao(ATIVACAO_ID, 'CODIGO_SOLICITADO', -300);
    await agendador.avancarAtivacao(ATIVACAO_ID, 'AGUARDANDO_NUMERO');
    expect(filas.ativacao.adicionados).toEqual([
      [
        TAREFA_AVANCAR_ATIVACAO,
        { ativacaoId: ATIVACAO_ID },
        {
          jobId: `ativacao-${ATIVACAO_ID}-NUMERO_ADICIONADO`,
          delay: 5000,
          attempts: 3,
          removeOnComplete: true,
          removeOnFail: true,
        },
      ],
      [
        TAREFA_AVANCAR_ATIVACAO,
        { ativacaoId: ATIVACAO_ID },
        expect.objectContaining({ jobId: `ativacao-${ATIVACAO_ID}-CODIGO_SOLICITADO`, delay: 0 }),
      ],
      [
        TAREFA_AVANCAR_ATIVACAO,
        { ativacaoId: ATIVACAO_ID },
        expect.objectContaining({ jobId: `ativacao-${ATIVACAO_ID}-AGUARDANDO_NUMERO`, delay: 0 }),
      ],
    ]);
  });

  it('webhook: jobId pelo resumo do corpo, sem `:` em nenhum jobId', async () => {
    const { filas, agendador } = montar();
    const resumo = 'a'.repeat(64);
    const corpo = { object: 'whatsapp_business_account', entry: [] };
    await agendador.processarWebhook(resumo, corpo);
    await agendador.sincronizarBm(BM_ID);
    await agendador.avancarAtivacao(ATIVACAO_ID, 'REGISTRADO', 1);
    expect(filas.webhooks.adicionados).toEqual([
      [TAREFA_PROCESSAR_WEBHOOK, { corpo }, { jobId: `meta-webhook-${resumo}` }],
    ]);
    const jobIds = [filas.sincronizacao, filas.ativacao, filas.webhooks].flatMap((fila) =>
      fila.adicionados.map(([, , opcoes]) => String(opcoes['jobId'])),
    );
    expect(jobIds).toHaveLength(3);
    for (const jobId of jobIds) expect(jobId).not.toContain(':');
  });

  it('nomes das filas e tarefas (contrato com o módulo)', () => {
    expect([FILA_META_SINCRONIZACAO, FILA_META_ATIVACAO, FILA_META_WEBHOOKS]).toEqual([
      'meta-sincronizacao',
      'meta-ativacao',
      'meta-webhooks',
    ]);
  });
});

describe('AgendadorRotinasMeta', () => {
  it('registra os Job Schedulers da sincronização periódica e da varredura, com uma tentativa', async () => {
    const sincronizacao = { upsertJobScheduler: jest.fn<FilaComAgendador['upsertJobScheduler']>() };
    const ativacao = { upsertJobScheduler: jest.fn<FilaComAgendador['upsertJobScheduler']>() };
    await new AgendadorRotinasMeta(sincronizacao, ativacao, {
      sincronizacaoIntervaloMs: 21_600_000,
      varreduraIntervaloMs: 60_000,
    }).onApplicationBootstrap();
    expect(sincronizacao.upsertJobScheduler.mock.calls).toEqual([
      [
        TAREFA_AGENDAR_SINCRONIZACOES,
        { every: 21_600_000 },
        { name: TAREFA_AGENDAR_SINCRONIZACOES, opts: { attempts: 1 } },
      ],
    ]);
    expect(ativacao.upsertJobScheduler.mock.calls).toEqual([
      [
        TAREFA_VARRER_ATIVACOES,
        { every: 60_000 },
        { name: TAREFA_VARRER_ATIVACOES, opts: { attempts: 1 } },
      ],
    ]);
  });
});

describe('SincronizacaoMetaProcessador', () => {
  it('rotina periódica, sincronização de uma BM, tarefa desconhecida e dados inválidos', async () => {
    const agendar = casoDeUso({ enfileiradas: 3 });
    const sincronizar = casoDeUso('SINCRONIZADA');
    const log = logger();
    const aviso = jest.spyOn(log, 'warn');
    const processador = new SincronizacaoMetaProcessador(como(agendar), como(sincronizar), log);

    expect(
      await processador.process({ name: TAREFA_AGENDAR_SINCRONIZACOES, id: '1', data: {} }),
    ).toBe('ENFILEIRADAS:3');
    expect(
      await processador.process({ name: TAREFA_SINCRONIZAR_BM, id: '2', data: { bmId: BM_ID } }),
    ).toBe('SINCRONIZADA');
    expect(sincronizar.executar).toHaveBeenCalledWith({ bmId: BM_ID });
    expect(await processador.process({ name: 'outra', id: '3', data: {} })).toBe('IGNORADA');
    expect(aviso).toHaveBeenCalledWith(
      { tarefa: 'outra', jobId: '3' },
      'tarefa desconhecida ignorada',
    );
    await expect(
      processador.process({ name: TAREFA_SINCRONIZAR_BM, id: '4', data: { bmId: 'x' } }),
    ).rejects.toBeInstanceOf(UnrecoverableError);
    expect(sincronizar.executar).toHaveBeenCalledTimes(1);
  });

  it('aoFalhar registra tarefa, tentativa e só o nome do erro', () => {
    const log = logger();
    const aviso = jest.spyOn(log, 'warn');
    new SincronizacaoMetaProcessador(como(casoDeUso()), como(casoDeUso()), log).aoFalhar(
      { name: TAREFA_SINCRONIZAR_BM, id: 'j1', attemptsMade: 2, opts: { attempts: 3 } },
      new TypeError('token segredo'),
    );
    expect(aviso).toHaveBeenCalledWith(
      {
        tarefa: TAREFA_SINCRONIZAR_BM,
        jobId: 'j1',
        tentativa: 2,
        tentativas: 3,
        erro: 'TypeError',
      },
      'job da meta falhou',
    );
  });
});

describe('AtivacaoMetaProcessador', () => {
  it('avança a ativação, varre as paradas (loga só se reenfileirou) e ignora o desconhecido', async () => {
    const avancar = casoDeUso('AVANCOU');
    const varrer = casoDeUso({ reenfileiradas: 2 });
    const log = logger();
    const info = jest.spyOn(log, 'info');
    const aviso = jest.spyOn(log, 'warn');
    const processador = new AtivacaoMetaProcessador(como(avancar), como(varrer), log);

    expect(
      await processador.process({
        name: TAREFA_AVANCAR_ATIVACAO,
        id: '1',
        data: { ativacaoId: ATIVACAO_ID },
      }),
    ).toBe('AVANCOU');
    expect(avancar.executar).toHaveBeenCalledWith({ ativacaoId: ATIVACAO_ID });
    expect(await processador.process({ name: TAREFA_VARRER_ATIVACOES, id: '2', data: {} })).toBe(
      'REENFILEIRADAS:2',
    );
    expect(info).toHaveBeenCalledWith({ reenfileiradas: 2 }, 'ativacoes reenfileiradas');

    info.mockClear();
    varrer.executar.mockResolvedValueOnce({ reenfileiradas: 0 });
    expect(await processador.process({ name: TAREFA_VARRER_ATIVACOES, id: '3', data: {} })).toBe(
      'REENFILEIRADAS:0',
    );
    expect(info).not.toHaveBeenCalled();

    expect(await processador.process({ name: 'outra', id: '4', data: {} })).toBe('IGNORADA');
    expect(aviso).toHaveBeenCalledWith(
      { tarefa: 'outra', jobId: '4' },
      'tarefa desconhecida ignorada',
    );
    await expect(
      processador.process({ name: TAREFA_AVANCAR_ATIVACAO, id: '5', data: {} }),
    ).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('aoFalhar registra a falha no log', () => {
    const log = logger();
    const aviso = jest.spyOn(log, 'warn');
    new AtivacaoMetaProcessador(como(casoDeUso()), como(casoDeUso()), log).aoFalhar(
      { name: TAREFA_AVANCAR_ATIVACAO, id: 'j2', attemptsMade: 3, opts: {} },
      new Error('banco'),
    );
    expect(aviso).toHaveBeenCalledWith(
      {
        tarefa: TAREFA_AVANCAR_ATIVACAO,
        jobId: 'j2',
        tentativa: 3,
        tentativas: undefined,
        erro: 'Error',
      },
      'job da meta falhou',
    );
  });
});

describe('WebhooksMetaProcessador', () => {
  it('lê o envelope e passa as alterações ao caso de uso; tarefa desconhecida é ignorada', async () => {
    const processar = casoDeUso({ aplicadas: 1, ignoradas: 1 });
    const log = logger();
    const info = jest.spyOn(log, 'info');
    const aviso = jest.spyOn(log, 'warn');
    const processador = new WebhooksMetaProcessador(como(processar), log);
    const corpo = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '7001',
          changes: [
            { field: 'account_alerts', value: { alert_type: 'A' } },
            { field: 'messages', value: {} },
          ],
        },
      ],
    };

    expect(
      await processador.process({ name: TAREFA_PROCESSAR_WEBHOOK, id: 'w1', data: { corpo } }),
    ).toEqual({ aplicadas: 1, ignoradas: 1 });
    expect(processar.executar).toHaveBeenCalledWith([
      { campo: 'account_alerts', metaWabaId: '7001', tipoAlerta: 'A' },
      { campo: 'outro', metaWabaId: '7001', nome: 'messages' },
    ]);
    expect(info).toHaveBeenCalledWith(
      { jobId: 'w1', aplicadas: 1, ignoradas: 1 },
      'webhook da meta processado',
    );

    expect(await processador.process({ name: 'outra', id: 'w2', data: { corpo } })).toEqual({
      aplicadas: 0,
      ignoradas: 0,
    });
    expect(aviso).toHaveBeenCalledWith(
      { tarefa: 'outra', jobId: 'w2' },
      'tarefa desconhecida ignorada',
    );
    expect(processar.executar).toHaveBeenCalledTimes(1);

    await processador.process({ name: TAREFA_PROCESSAR_WEBHOOK, id: 'w3', data: { corpo: null } });
    expect(processar.executar).toHaveBeenLastCalledWith([]);
    for (const data of [{}, null]) {
      await expect(
        processador.process({ name: TAREFA_PROCESSAR_WEBHOOK, id: 'w4', data }),
      ).rejects.toBeInstanceOf(UnrecoverableError);
    }
    expect(processar.executar).toHaveBeenCalledTimes(2);
  });
});

describe('OuvintesPedidosMeta', () => {
  it('nomes dos eventos da 006', () => {
    expect([
      EVENTO_PEDIDO_NUMERO_OBTIDO,
      EVENTO_PEDIDO_CODIGO_RECEBIDO,
      EVENTO_PEDIDO_CANCELADO,
      EVENTO_PEDIDO_EXPIRADO,
      EVENTO_PEDIDO_CONCLUIDO,
    ]).toEqual([
      'pedido.numero_obtido',
      'pedido.codigo_recebido',
      'pedido.cancelado',
      'pedido.expirado',
      'pedido.concluido',
    ]);
  });

  it('cada evento sinaliza a ativação do pedido; erro só vai para o log', async () => {
    const sinalizar = casoDeUso();
    const log = logger();
    const erroLog = jest.spyOn(log, 'error');
    const ouvintes = new OuvintesPedidosMeta(como(sinalizar), log);
    const evento = { pedidoId: PEDIDO_ID };
    const reacoes: [(e: typeof evento) => Promise<void>, string][] = [
      [(e) => ouvintes.aoObterNumero(e), EVENTO_PEDIDO_NUMERO_OBTIDO],
      [(e) => ouvintes.aoReceberCodigo(e), EVENTO_PEDIDO_CODIGO_RECEBIDO],
      [(e) => ouvintes.aoCancelar(e), EVENTO_PEDIDO_CANCELADO],
      [(e) => ouvintes.aoExpirar(e), EVENTO_PEDIDO_EXPIRADO],
      [(e) => ouvintes.aoConcluir(e), EVENTO_PEDIDO_CONCLUIDO],
    ];

    for (const [reagir] of reacoes) await reagir(evento);
    expect(sinalizar.executar.mock.calls).toEqual(reacoes.map(() => [{ pedidoId: PEDIDO_ID }]));
    expect(erroLog).not.toHaveBeenCalled();

    for (const [reagir, nome] of reacoes) {
      const falha = new Error('redis fora');
      sinalizar.executar.mockRejectedValueOnce(falha);
      await expect(reagir(evento)).resolves.toBeUndefined();
      expect(erroLog).toHaveBeenLastCalledWith(
        { err: falha, pedidoId: PEDIDO_ID, evento: nome },
        'falha ao sinalizar a ativacao do pedido',
      );
    }
    expect(erroLog).toHaveBeenCalledTimes(5);
  });
});

describe('NotificadorMetaAdaptador', () => {
  const aviso = {
    organizacaoId: ORGANIZACAO_ID,
    ativacaoId: ATIVACAO_ID,
    pedidoId: PEDIDO_ID,
    usuarioId: USUARIO_ID,
    mensagem: 'O número foi registrado na WABA.',
  };

  it('reautorização vai para quem tem meta:gerenciar, com link das BMs e a chave do ciclo', async () => {
    const criar = casoDeUso();
    await new NotificadorMetaAdaptador(como(criar)).reautorizacaoNecessaria({
      organizacaoId: ORGANIZACAO_ID,
      bmId: BM_ID,
      nomeBm: 'Loja Matriz',
      chave: `meta-reautorizacao-${BM_ID}-1`,
    });
    expect(criar.executar.mock.calls).toEqual([
      [
        {
          organizacaoId: ORGANIZACAO_ID,
          tipo: 'meta.reautorizacao_necessaria',
          titulo: 'Reconecte sua BM da Meta',
          mensagem: expect.stringContaining('BM Loja Matriz'),
          link: '/integracoes/bms',
          referencia: { tipo: 'bm_meta', id: BM_ID },
          destinatarios: { permissao: 'meta:gerenciar' },
          chaveDeduplicacao: `meta-reautorizacao-${BM_ID}-1`,
        },
      ],
    ]);
  });

  it('ativação concluída e falha vão ao criador do pedido e a quem tem meta:gerenciar', async () => {
    const criar = casoDeUso();
    const notificador = new NotificadorMetaAdaptador(como(criar));
    await notificador.ativacaoConcluida(aviso);
    await notificador.ativacaoFalhou(aviso);
    const base = {
      organizacaoId: ORGANIZACAO_ID,
      mensagem: aviso.mensagem,
      link: `/pedidos/${PEDIDO_ID}`,
      referencia: { tipo: 'pedido', id: PEDIDO_ID },
    };
    const concluida = {
      ...base,
      tipo: 'meta.ativacao_concluida',
      titulo: 'Número ativado na WABA',
    };
    const falhou = {
      ...base,
      tipo: 'meta.ativacao_falhou',
      titulo: 'A ativação do número na WABA falhou',
    };
    expect(criar.executar.mock.calls).toEqual([
      [{ ...concluida, destinatarios: { usuarioIds: [USUARIO_ID] } }],
      [{ ...concluida, destinatarios: { permissao: 'meta:gerenciar' } }],
      [{ ...falhou, destinatarios: { usuarioIds: [USUARIO_ID] } }],
      [{ ...falhou, destinatarios: { permissao: 'meta:gerenciar' } }],
    ]);
  });
});

describe('PedidosConsultaAdaptador', () => {
  it('consulta o pedido pelo caso de uso da 006 e devolve só o que a ativação usa', async () => {
    const codigoRecebidoEm = new Date('2026-12-03T12:05:00.000Z');
    const consultar = casoDeUso({
      id: PEDIDO_ID,
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: USUARIO_ID,
      chaveApiId: null,
      nivel: 'SILVER',
      status: 'CODIGO_RECEBIDO',
      precoCentavos: 1300n,
      numeroTelefone: '+5511988427301',
      codigoRecebido: '734-210',
      codigoRecebidoEm,
      janelaExpiraEm: new Date(0),
      tentativaAtual: 1,
      ativacaoWaba: null,
      criadoEm: new Date(0),
      atualizadoEm: new Date(0),
    });
    expect(await new PedidosConsultaAdaptador(como(consultar)).consultar(PEDIDO_ID)).toEqual({
      id: PEDIDO_ID,
      organizacaoId: ORGANIZACAO_ID,
      usuarioId: USUARIO_ID,
      status: 'CODIGO_RECEBIDO',
      numeroTelefone: '+5511988427301',
      codigoRecebido: '734-210',
      codigoRecebidoEm,
    });
    expect(consultar.executar).toHaveBeenCalledWith({ pedidoId: PEDIDO_ID });
  });

  it('erro do caso de uso da 006 sobe sem tratamento', async () => {
    const consultar = casoDeUso();
    consultar.executar.mockRejectedValueOnce(new Error('PEDIDOS_NAO_ENCONTRADO'));
    await expect(
      new PedidosConsultaAdaptador(como(consultar)).consultar(PEDIDO_ID),
    ).rejects.toThrow('PEDIDOS_NAO_ENCONTRADO');
  });
});
