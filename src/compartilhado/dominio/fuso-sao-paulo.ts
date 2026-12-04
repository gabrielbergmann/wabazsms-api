/** Datas do extrato e do CSV em `America/Sao_Paulo` (RF14, RF15); gravação sempre em UTC. */
export const FUSO_SAO_PAULO = 'America/Sao_Paulo';

const PARTES = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO_SAO_PAULO,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

type Parte = 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second';

function partesEmSaoPaulo(instante: Date): Record<Parte, string> {
  const partes: Record<Parte, string> = {
    year: '',
    month: '',
    day: '',
    hour: '',
    minute: '',
    second: '',
  };
  for (const parte of PARTES.formatToParts(instante)) {
    if (parte.type in partes) partes[parte.type as Parte] = parte.value;
  }
  return partes;
}

/** Diferença entre o relógio de São Paulo e o UTC no instante (ex.: −3 h). */
function deslocamentoMs(instante: Date): number {
  const p = partesEmSaoPaulo(instante);
  const comoUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour),
    Number(p.minute),
    Number(p.second),
  );
  return comoUtc - Math.floor(instante.getTime() / 1000) * 1000;
}

/** Meia-noite de `AAAA-MM-DD` em São Paulo, como instante UTC; `null` se a data não existe. */
export function inicioDoDiaEmSaoPaulo(data: string): Date | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (partes === null) return null;
  const [ano, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const meiaNoiteUtc = new Date(Date.UTC(ano, mes - 1, dia));
  if (meiaNoiteUtc.getUTCDate() !== dia || meiaNoiteUtc.getUTCMonth() !== mes - 1) return null;
  return new Date(meiaNoiteUtc.getTime() - deslocamentoMs(meiaNoiteUtc));
}

/** `dd/mm/aaaa HH:mm:ss` em São Paulo (CSV do extrato). */
export function formatarDataHoraSaoPaulo(instante: Date): string {
  const p = partesEmSaoPaulo(instante);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

/** `AAAA-MM-DD` do dia em São Paulo (nome do arquivo do extrato). */
export function dataSaoPaulo(instante: Date): string {
  const p = partesEmSaoPaulo(instante);
  return `${p.year}-${p.month}-${p.day}`;
}
