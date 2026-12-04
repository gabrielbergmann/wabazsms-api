import { Injectable } from '@nestjs/common';
import { EnfileirarEmailCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/enfileirar-email.caso-de-uso';
import type { EmailConvite, EmailConvitePorta } from '../../aplicacao/portas/email-convite.porta';

const FORMATO_VALIDADE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** "10/12/2026 às 09:00 (horário de Brasília)". */
export function formatarValidade(data: Date): string {
  const partes = FORMATO_VALIDADE.formatToParts(data);
  const parte = (tipo: Intl.DateTimeFormatPartTypes): string =>
    partes.find((candidata) => candidata.type === tipo)?.value ?? '';
  return `${parte('day')}/${parte('month')}/${parte('year')} às ${parte('hour')}:${parte('minute')} (horário de Brasília)`;
}

/**
 * E-mail `CONVITE` pela fila do módulo notificacoes. O link com token vai cifrado no job
 * (ADR-011 da spec 002); o `jobId` leva o número do envio, para o reenvio não ser deduplicado.
 */
@Injectable()
export class EmailConviteAdaptador implements EmailConvitePorta {
  constructor(private readonly enfileirarEmail: EnfileirarEmailCasoDeUso) {}

  enfileirar(email: EmailConvite): Promise<void> {
    return this.enfileirarEmail.executar({
      modelo: 'CONVITE',
      para: email.para,
      idAssunto: `${email.conviteId}-${email.envios}`,
      parametros: {
        convidadoPor: email.convidadoPor,
        organizacao: email.organizacao,
        perfil: email.perfil,
        validade: formatarValidade(email.expiraEm),
      },
      parametrosSensiveis: { link: email.link },
    });
  }
}
