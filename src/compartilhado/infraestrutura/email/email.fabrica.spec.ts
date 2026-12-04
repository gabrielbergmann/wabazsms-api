import { describe, expect, it } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../config/ambiente.esquema';
import { EnviadorEmailSes } from './enviador-email-ses';
import { EnviadorEmailSmtp } from './enviador-email-smtp';
import { criarEnviadorEmail } from './email.fabrica';

const base = { EMAIL_REMETENTE: 'WabazSMS <nao-responda@exemplo.com>' };

describe('criarEnviadorEmail', () => {
  it('cria o adaptador SMTP (Mailpit local), com ou sem autenticacao', () => {
    const smtp = {
      EMAIL_ADAPTADOR: 'smtp',
      SMTP_HOST: 'localhost',
      SMTP_PORTA: 1125,
      SMTP_SEGURO: false,
    };
    expect(
      criarEnviadorEmail(new ConfigService<Ambiente, true>({ ...base, ...smtp })),
    ).toBeInstanceOf(EnviadorEmailSmtp);
    expect(
      criarEnviadorEmail(
        new ConfigService<Ambiente, true>({
          ...base,
          ...smtp,
          SMTP_USUARIO: 'u',
          SMTP_SENHA: 's',
          EMAIL_RESPONDER_PARA: 'suporte@exemplo.com',
        }),
      ),
    ).toBeInstanceOf(EnviadorEmailSmtp);
  });

  it('cria o adaptador SES sem chamar a AWS', () => {
    expect(
      criarEnviadorEmail(
        new ConfigService<Ambiente, true>({
          ...base,
          EMAIL_ADAPTADOR: 'ses',
          SES_REGIAO: 'sa-east-1',
          SES_CONFIGURATION_SET: 'wabazsms',
        }),
      ),
    ).toBeInstanceOf(EnviadorEmailSes);
    expect(
      criarEnviadorEmail(
        new ConfigService<Ambiente, true>({
          ...base,
          EMAIL_ADAPTADOR: 'ses',
          SES_REGIAO: 'sa-east-1',
        }),
      ),
    ).toBeInstanceOf(EnviadorEmailSes);
  });
});
