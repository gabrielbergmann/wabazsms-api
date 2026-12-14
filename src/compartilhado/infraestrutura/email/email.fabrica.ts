import { SESv2Client } from '@aws-sdk/client-sesv2';
import type { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import type { EnviadorEmail } from '../../aplicacao/enviador-email.porta';
import type { Ambiente } from '../config/ambiente.esquema';
import { EnviadorEmailSes } from './enviador-email-ses';
import { EnviadorEmailSmtp } from './enviador-email-smtp';

/** Escolhe o adaptador por `EMAIL_ADAPTADOR` (ADR-001.15 da spec 001). */
export function criarEnviadorEmail(config: ConfigService<Ambiente, true>): EnviadorEmail {
  const remetente = config.get('EMAIL_REMETENTE', { infer: true });
  const responderPara = config.get('EMAIL_RESPONDER_PARA', { infer: true });
  const opcoes = { remetente, ...(responderPara === undefined ? {} : { responderPara }) };

  if (config.get('EMAIL_ADAPTADOR', { infer: true }) === 'ses') {
    const configurationSet = config.get('SES_CONFIGURATION_SET', { infer: true });
    return new EnviadorEmailSes(
      new SESv2Client({ region: config.get('SES_REGIAO', { infer: true }) }),
      {
        ...opcoes,
        ...(configurationSet === undefined ? {} : { configurationSet }),
      },
    );
  }

  return new EnviadorEmailSmtp(createTransport(opcoesTransporteSmtp(config)), opcoes);
}

/**
 * Opções do transporte SMTP. Em produção exige TLS (ADR-001.26): na porta 587 o envio só
 * acontece depois do STARTTLS; localmente o Mailpit segue sem TLS.
 */
export function opcoesTransporteSmtp(config: ConfigService<Ambiente, true>): SMTPTransport.Options {
  const usuario = config.get('SMTP_USUARIO', { infer: true });
  const senha = config.get('SMTP_SENHA', { infer: true });
  return {
    host: config.get('SMTP_HOST', { infer: true }),
    port: config.get('SMTP_PORTA', { infer: true }),
    secure: config.get('SMTP_SEGURO', { infer: true }),
    ...(config.get('NODE_ENV', { infer: true }) === 'production' ? { requireTLS: true } : {}),
    ...(usuario === undefined || senha === undefined
      ? {}
      : { auth: { user: usuario, pass: senha } }),
  };
}
