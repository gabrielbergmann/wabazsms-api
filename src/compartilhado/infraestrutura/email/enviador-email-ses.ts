import { SendEmailCommand, type SendEmailCommandOutput } from '@aws-sdk/client-sesv2';
import type { EnviadorEmail, MensagemEmail } from '../../aplicacao/enviador-email.porta';
import { erroEnvioEmail, type OpcoesRemetente } from './enviador-email-smtp';

/** Recorte do SESv2Client usado aqui. */
export interface ClienteSes {
  send(comando: SendEmailCommand): Promise<Pick<SendEmailCommandOutput, 'MessageId'>>;
}

export interface OpcoesSes extends OpcoesRemetente {
  configurationSet?: string;
}

/**
 * Adaptador Amazon SES v2 (produção). Credenciais vêm só do ambiente (cadeia padrão do SDK);
 * nenhum teste chama a AWS: o cliente é injetado e simulado.
 */
export class EnviadorEmailSes implements EnviadorEmail {
  constructor(
    private readonly cliente: ClienteSes,
    private readonly opcoes: OpcoesSes,
  ) {}

  async enviar(mensagem: MensagemEmail): Promise<{ idMensagem: string }> {
    const comando = new SendEmailCommand({
      FromEmailAddress: this.opcoes.remetente,
      Destination: { ToAddresses: [mensagem.para] },
      ...(this.opcoes.responderPara === undefined
        ? {}
        : { ReplyToAddresses: [this.opcoes.responderPara] }),
      ...(this.opcoes.configurationSet === undefined
        ? {}
        : { ConfigurationSetName: this.opcoes.configurationSet }),
      EmailTags: [{ Name: 'tipo', Value: mensagem.tipo }],
      Content: {
        Simple: {
          Subject: { Data: mensagem.assunto, Charset: 'UTF-8' },
          Body: {
            Html: { Data: mensagem.html, Charset: 'UTF-8' },
            Text: { Data: mensagem.texto, Charset: 'UTF-8' },
          },
        },
      },
    });
    try {
      const resposta = await this.cliente.send(comando);
      return { idMensagem: resposta.MessageId ?? '' };
    } catch (erro) {
      throw erroEnvioEmail(erro);
    }
  }
}
