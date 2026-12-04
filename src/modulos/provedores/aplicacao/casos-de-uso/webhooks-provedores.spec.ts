import { beforeEach, describe, expect, it } from '@jest/globals';
import { AmbienteProvedores } from '../../../../../test/falsos/provedores.ambiente';
import { AGORA, provedor, tentativa } from '../../../../../test/falsos/provedores.falsos';
import type { WebhookChipSmsEntrada } from './receber-webhook-chipsms.caso-de-uso';

const SEGREDO_CIFRADO = 'cifrado(provedores:segredo-webhook:CHIPSMS)segredo';

describe('webhooks dos fornecedores', () => {
  let amb: AmbienteProvedores;

  beforeEach(async () => {
    amb = new AmbienteProvedores();
    await amb.tentativas.inserir(
      tentativa({ provedorId: 'prov-chipsms', referenciaExterna: 'c-1' }),
    );
  });

  describe('ChipSMS', () => {
    const entrada = (mudancas: Partial<WebhookChipSmsEntrada> = {}): WebhookChipSmsEntrada => ({
      corpoBruto: new TextEncoder().encode('{}'),
      timestamp: String(Math.floor(AGORA.getTime() / 1000)),
      assinatura: 'ok:segredo',
      entrega: 'd-1',
      evento: { tipo: 'sms.received', compraId: 'c-1' },
      ...mudancas,
    });

    beforeEach(async () => {
      await amb.provedores.salvar(provedor('CHIPSMS', { segredoWebhookCifrado: SEGREDO_CIFRADO }));
    });

    it('assinatura válida enfileira uma consulta; repetida é ignorada', async () => {
      expect(await amb.webhookChipSms.executar(entrada())).toBe('ENFILEIRADA');
      expect(amb.agendador.chamadas).toEqual([
        { tipo: 'webhook', tentativaId: 'tent-1', entrega: 'd-1' },
      ]);
      expect(await amb.webhookChipSms.executar(entrada())).toBe('REPETIDA');
    });

    it('aceita horário em milissegundos e ISO; ignora evento sem interesse ou desconhecido', async () => {
      expect(
        await amb.webhookChipSms.executar(
          entrada({ entrega: 'd-2', timestamp: String(AGORA.getTime()), evento: null }),
        ),
      ).toBe('IGNORADA');
      expect(
        await amb.webhookChipSms.executar(
          entrada({
            entrega: 'd-3',
            timestamp: AGORA.toISOString(),
            evento: { tipo: 'purchase.created', compraId: 'c-1' },
          }),
        ),
      ).toBe('IGNORADA');
      expect(
        await amb.webhookChipSms.executar(
          entrada({ entrega: 'd-4', evento: { tipo: 'purchase.cancelled', compraId: 'outra' } }),
        ),
      ).toBe('DESCONHECIDA');
    });

    it.each([
      ['CABECALHOS', { assinatura: undefined }],
      ['CABECALHOS', { corpoBruto: null }],
      ['HORARIO', { timestamp: String(Math.floor(AGORA.getTime() / 1000) - 301) }],
      ['HORARIO', { timestamp: 'ontem' }],
      ['ASSINATURA', { assinatura: 'ok:outro' }],
    ] as const)('recusa com motivo %s', async (motivo, mudancas) => {
      await expect(amb.webhookChipSms.executar(entrada(mudancas))).rejects.toMatchObject({
        codigo: 'PROVEDORES_WEBHOOK_ASSINATURA_INVALIDA',
        contexto: { motivo },
      });
      expect(amb.agendador.chamadas).toEqual([]);
    });

    it('sem segredo cadastrado recusa tudo', async () => {
      await amb.provedores.salvar(provedor('CHIPSMS', { segredoWebhookCifrado: null }));
      await expect(amb.webhookChipSms.executar(entrada())).rejects.toMatchObject({
        contexto: { motivo: 'SEM_SEGREDO' },
      });
    });
  });

  describe('OnlineSim', () => {
    beforeEach(async () => {
      await amb.provedores.salvar(provedor('ONLINESIM', { tokenWebhookHash: 'hash:tok' }));
      await amb.tentativas.inserir(
        tentativa({ id: 'tent-2', provedorId: 'prov-onlinesim', referenciaExterna: '777' }),
      );
    });

    it('token certo e SMS recebido enfileira consulta', async () => {
      expect(
        await amb.webhookOnlineSim.executar({
          token: 'tok',
          aviso: { tipo: 'receiving_sms', operacaoId: '777' },
        }),
      ).toBe('ENFILEIRADA');
      expect(amb.agendador.chamadas).toEqual([
        { tipo: 'webhook', tentativaId: 'tent-2', entrega: `onlinesim-${String(AGORA.getTime())}` },
      ]);
      expect(
        await amb.webhookOnlineSim.executar({
          token: 'tok',
          aviso: { tipo: 'receiving_sms', operacaoId: '1' },
        }),
      ).toBe('DESCONHECIDA');
      expect(await amb.webhookOnlineSim.executar({ token: 'tok', aviso: null })).toBe('IGNORADA');
    });

    it('token errado ou não gerado é 404', async () => {
      await expect(
        amb.webhookOnlineSim.executar({ token: 'errado', aviso: null }),
      ).rejects.toMatchObject({ codigo: 'PROVEDORES_WEBHOOK_TOKEN_INVALIDO' });
      await amb.provedores.salvar(provedor('ONLINESIM', { tokenWebhookHash: null }));
      await expect(
        amb.webhookOnlineSim.executar({ token: 'tok', aviso: null }),
      ).rejects.toMatchObject({ codigo: 'PROVEDORES_WEBHOOK_TOKEN_INVALIDO' });
    });
  });
});
