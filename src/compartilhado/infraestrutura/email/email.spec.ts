import { describe, expect, it, jest } from '@jest/globals';
import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import type { SendMailOptions } from 'nodemailer';
import { ErroDominio } from '../../dominio/erro-dominio';
import { EnviadorEmailSes } from './enviador-email-ses';
import { EnviadorEmailSmtp } from './enviador-email-smtp';

const mensagem = {
  para: 'cliente@exemplo.com',
  assunto: 'Confirme seu e-mail',
  html: '<p>oi</p>',
  texto: 'oi',
  tipo: 'confirmacao_cadastro',
};

describe('EnviadorEmailSmtp', () => {
  it('monta a mensagem com remetente, resposta e tipo', async () => {
    const sendMail = jest.fn<(opcoes: SendMailOptions) => Promise<{ messageId: string }>>(() =>
      Promise.resolve({ messageId: '<abc@local>' }),
    );
    const transporte = { sendMail };
    const enviador = new EnviadorEmailSmtp(transporte, {
      remetente: 'WabazSMS <nao-responda@exemplo.com>',
      responderPara: 'suporte@exemplo.com',
    });

    await expect(enviador.enviar(mensagem)).resolves.toEqual({ idMensagem: '<abc@local>' });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'WabazSMS <nao-responda@exemplo.com>',
        to: 'cliente@exemplo.com',
        replyTo: 'suporte@exemplo.com',
        headers: { 'X-Wabazsms-Tipo': 'confirmacao_cadastro' },
      }),
    );
  });

  it('converte falha de envio em erro de integracao', async () => {
    const transporte = { sendMail: () => Promise.reject(new Error('conexao recusada')) };
    const enviador = new EnviadorEmailSmtp(transporte, { remetente: 'a@exemplo.com' });

    await expect(enviador.enviar(mensagem)).rejects.toMatchObject({
      codigo: 'EMAIL_FALHA_ENVIO',
      tipo: 'INTEGRACAO',
    });
  });
});

describe('EnviadorEmailSes', () => {
  it('envia SendEmailCommand com tag de tipo e configuration set', async () => {
    const send = jest.fn((comando: SendEmailCommand) => {
      expect(comando).toBeInstanceOf(SendEmailCommand);
      return Promise.resolve({ MessageId: 'ses-1' });
    });
    const cliente = { send };
    const enviador = new EnviadorEmailSes(cliente, {
      remetente: 'a@exemplo.com',
      configurationSet: 'wabazsms',
    });

    await expect(enviador.enviar(mensagem)).resolves.toEqual({ idMensagem: 'ses-1' });
    const comando = send.mock.calls[0]?.[0];
    expect(comando?.input).toMatchObject({
      FromEmailAddress: 'a@exemplo.com',
      Destination: { ToAddresses: ['cliente@exemplo.com'] },
      ConfigurationSetName: 'wabazsms',
      EmailTags: [{ Name: 'tipo', Value: 'confirmacao_cadastro' }],
    });
  });

  it('converte falha do SES em erro de integracao', async () => {
    const cliente = { send: () => Promise.reject(new Error('throttling')) };
    const enviador = new EnviadorEmailSes(cliente, { remetente: 'a@exemplo.com' });

    await expect(enviador.enviar(mensagem)).rejects.toBeInstanceOf(ErroDominio);
  });
});
