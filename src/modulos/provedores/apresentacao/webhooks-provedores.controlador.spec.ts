import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { AmbienteProvedores } from '../../../../test/falsos/provedores.ambiente';
import { AGORA, provedor, tentativa } from '../../../../test/falsos/provedores.falsos';
import { WebhooksProvedoresControlador } from './webhooks-provedores.controlador';

function requisicao(corpo: unknown, bruto: string | null): RawBodyRequest<Request> {
  const req = Object.assign(Object.create(null) as RawBodyRequest<Request>, { body: corpo });
  if (bruto !== null) req.rawBody = Buffer.from(bruto);
  return req;
}

describe('WebhooksProvedoresControlador', () => {
  let amb: AmbienteProvedores;
  let logger: PinoLogger;
  let controlador: WebhooksProvedoresControlador;

  beforeEach(async () => {
    amb = new AmbienteProvedores();
    logger = new PinoLogger({ pinoHttp: { level: 'silent' } });
    controlador = new WebhooksProvedoresControlador(
      amb.webhookChipSms,
      amb.webhookOnlineSim,
      logger,
    );
    await amb.provedores.salvar(
      provedor('CHIPSMS', {
        segredoWebhookCifrado: 'cifrado(provedores:segredo-webhook:CHIPSMS)s',
      }),
    );
    await amb.provedores.salvar(provedor('ONLINESIM', { tokenWebhookHash: 'hash:tok' }));
    await amb.tentativas.inserir(
      tentativa({ provedorId: 'prov-chipsms', referenciaExterna: '10' }),
    );
    await amb.tentativas.inserir(
      tentativa({ id: 'tent-2', provedorId: 'prov-onlinesim', referenciaExterna: '20' }),
    );
  });

  it('ChipSMS: lê o evento do corpo e responde 200', async () => {
    const corpo = { event: 'sms.received', data: { compraId: 10 } };
    const resposta = await controlador.receberChipSms(
      requisicao(corpo, JSON.stringify(corpo)),
      String(Math.floor(AGORA.getTime() / 1000)),
      'ok:s',
      'entrega-1',
    );
    expect(resposta).toEqual({ recebido: true });
    expect(amb.agendador.chamadas).toEqual([
      { tipo: 'webhook', tentativaId: 'tent-1', entrega: 'entrega-1' },
    ]);
  });

  it('ChipSMS: corpo fora do formato é ignorado e sem corpo bruto é recusado', async () => {
    await controlador.receberChipSms(
      requisicao({ x: 1 }, '{}'),
      String(AGORA.getTime()),
      'ok:s',
      'e2',
    );
    expect(amb.agendador.chamadas).toEqual([]);
    await expect(
      controlador.receberChipSms(requisicao({}, null), String(AGORA.getTime()), 'ok:s', 'e3'),
    ).rejects.toMatchObject({ codigo: 'PROVEDORES_WEBHOOK_ASSINATURA_INVALIDA' });
  });

  it('OnlineSim: avisa operação desconhecida no log em warn', async () => {
    const aviso = jest.spyOn(logger, 'warn');
    await controlador.receberOnlineSim(
      'tok',
      requisicao({ webhook_type: 'receiving_sms', operation_id: 20 }, null),
    );
    expect(amb.agendador.chamadas).toEqual([
      expect.objectContaining({ tipo: 'webhook', tentativaId: 'tent-2' }),
    ]);
    expect(
      await controlador.receberOnlineSim(
        'tok',
        requisicao({ webhook_type: 'receiving_sms', operation_id: '99' }, null),
      ),
    ).toEqual({ recebido: true });
    expect(aviso).toHaveBeenCalledWith(
      { provedor: 'ONLINESIM' },
      'webhook de operacao desconhecida',
    );
    await controlador.receberOnlineSim('tok', requisicao('texto', null));
  });
});
