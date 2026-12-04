import type {
  EnviadorEmail,
  MensagemEmail,
} from '../../src/compartilhado/aplicacao/enviador-email.porta';

const INTERVALO_MS = 25;

/** `EnviadorEmail` falso: guarda as mensagens que o worker da fila de e-mail entregaria. */
export class EnviadorEmailFalso implements EnviadorEmail {
  readonly mensagens: MensagemEmail[] = [];

  enviar(mensagem: MensagemEmail): Promise<{ idMensagem: string }> {
    this.mensagens.push(mensagem);
    return Promise.resolve({ idMensagem: `falso-${String(this.mensagens.length)}` });
  }

  para(email: string, tipo?: string): MensagemEmail[] {
    return this.mensagens.filter(
      (mensagem) => mensagem.para === email && (tipo === undefined || mensagem.tipo === tipo),
    );
  }

  /** Espera (o worker do BullMQ é assíncrono) até haver `quantidade` mensagens que casem. */
  async esperar(
    email: string,
    tipo: string,
    quantidade = 1,
    tempoLimiteMs = 10000,
  ): Promise<MensagemEmail[]> {
    const limite = Date.now() + tempoLimiteMs;
    while (Date.now() < limite) {
      const encontradas = this.para(email, tipo);
      if (encontradas.length >= quantidade) return encontradas;
      await new Promise((resolver) => setTimeout(resolver, INTERVALO_MS));
    }
    throw new Error(`sem ${String(quantidade)} e-mail(s) ${tipo} para ${email}`);
  }
}

/** Token do link (`?token=`) do corpo em texto de um e-mail. */
export function tokenDoEmail(mensagem: MensagemEmail | undefined): string {
  const link = /https?:\/\/\S+/.exec(mensagem?.texto ?? '')?.[0];
  const token = link === undefined ? null : new URL(link).searchParams.get('token');
  if (token === null) throw new Error('e-mail sem link com token');
  return token;
}
