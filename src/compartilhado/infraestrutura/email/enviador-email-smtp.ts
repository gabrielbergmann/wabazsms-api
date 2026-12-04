import type { SendMailOptions } from 'nodemailer';
import type { EnviadorEmail, MensagemEmail } from '../../aplicacao/enviador-email.porta';
import { ErroDominio } from '../../dominio/erro-dominio';

export interface OpcoesRemetente {
  remetente: string;
  responderPara?: string;
}

/** Recorte do transporte do nodemailer usado aqui (facilita o teste sem servidor SMTP). */
export interface TransporteEmail {
  sendMail(opcoes: SendMailOptions): Promise<{ messageId: string }>;
}

export function erroEnvioEmail(causa: unknown): ErroDominio {
  return new ErroDominio({
    codigo: 'EMAIL_FALHA_ENVIO',
    tipo: 'INTEGRACAO',
    mensagemUsuario: 'Não conseguimos enviar o e-mail agora. Tente de novo em alguns minutos.',
    contexto: { causa: causa instanceof Error ? causa.message : 'desconhecida' },
  });
}

/** Adaptador SMTP (nodemailer). No ambiente local entrega no Mailpit (ADR-001.15 da spec 001). */
export class EnviadorEmailSmtp implements EnviadorEmail {
  constructor(
    private readonly transporte: TransporteEmail,
    private readonly opcoes: OpcoesRemetente,
  ) {}

  async enviar(mensagem: MensagemEmail): Promise<{ idMensagem: string }> {
    try {
      const resultado = await this.transporte.sendMail({
        from: this.opcoes.remetente,
        to: mensagem.para,
        ...(this.opcoes.responderPara === undefined ? {} : { replyTo: this.opcoes.responderPara }),
        subject: mensagem.assunto,
        html: mensagem.html,
        text: mensagem.texto,
        headers: { 'X-Wabazsms-Tipo': mensagem.tipo },
      });
      return { idMensagem: resultado.messageId };
    } catch (erro) {
      throw erroEnvioEmail(erro);
    }
  }
}
