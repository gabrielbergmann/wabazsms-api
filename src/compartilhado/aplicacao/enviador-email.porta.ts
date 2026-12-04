export const ENVIADOR_EMAIL = Symbol('ENVIADOR_EMAIL');

export interface MensagemEmail {
  para: string;
  assunto: string;
  html: string;
  texto: string;
  /** Classifica o e-mail nas métricas do provedor (ex.: `confirmacao_cadastro`). */
  tipo: string;
}

/** Envia e-mail transacional (RF-NOT-01). Erro de envio vira ErroDominio do tipo INTEGRACAO. */
export interface EnviadorEmail {
  enviar(mensagem: MensagemEmail): Promise<{ idMensagem: string }>;
}
