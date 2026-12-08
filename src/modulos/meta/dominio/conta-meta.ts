/** BM, WABA e número como a spec 007 os guarda (dados da Meta preservados em texto). */

export const STATUS_BM_META = ['CONECTADA', 'EXIGE_REAUTORIZACAO'] as const;
export type StatusBmMeta = (typeof STATUS_BM_META)[number];
export const SITUACOES_CONTA_META = ['NORMAL', 'RESTRITA', 'BANIMENTO_AGENDADO', 'BANIDA'] as const;
export type SituacaoContaMeta = (typeof SITUACOES_CONTA_META)[number];

export interface BmMeta {
  id: string;
  organizacaoId: string;
  metaBmId: string;
  nome: string | null;
  status: StatusBmMeta;
  tokenCifrado: string;
  limiteMensagens: string | null;
  maxNumeros: number | null;
  motivoReautorizacao: string | null;
  conectadaEm: Date;
  conectadaPorUsuarioId: string;
  reautorizadaEm: Date | null;
  ultimaSincronizacaoEm: Date | null;
  sincronizacaoSolicitadaEm: Date | null;
  erroSincronizacao: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface WabaMeta {
  id: string;
  organizacaoId: string;
  bmId: string;
  metaWabaId: string;
  nome: string | null;
  saude: string | null;
  situacaoConta: SituacaoContaMeta;
  limiteMensagens: string | null;
  ultimoAlertaTipo: string | null;
  ultimoAlertaEm: Date | null;
  webhooksAssinadosEm: Date | null;
  sincronizadaEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NumeroWaba {
  id: string;
  organizacaoId: string;
  wabaId: string;
  metaNumeroId: string;
  waacId: string | null;
  numeroExibicao: string;
  nomeVerificado: string | null;
  statusNome: string | null;
  nomeSolicitado: string | null;
  decisaoNome: string | null;
  motivoRecusaNome: string | null;
  statusVerificacao: string | null;
  status: string | null;
  qualidade: string | null;
  plataforma: string | null;
  vazao: string | null;
  saude: string | null;
  limiteMensagens: string | null;
  sincronizadoEm: Date;
}

/** Motivo, em linguagem simples, de a WABA não aceitar novas ativações; `null` se aceita. */
export function motivoWabaIndisponivel(
  waba: Pick<WabaMeta, 'saude' | 'situacaoConta'>,
): string | null {
  switch (waba.situacaoConta) {
    case 'BANIDA':
      return 'a Meta baniu a conta';
    case 'BANIMENTO_AGENDADO':
      return 'a Meta agendou o banimento da conta';
    case 'RESTRITA':
      return 'a conta está restrita pela Meta';
    case 'NORMAL':
      return waba.saude === 'BLOCKED' ? 'a Meta bloqueou o envio de mensagens da conta' : null;
  }
}

/** Efeito do webhook `account_update` (spec 007, seção Webhook). */
export type EfeitoContaMeta =
  | { tipo: 'REAUTORIZAR'; motivo: string }
  | { tipo: 'SITUACAO'; situacao: SituacaoContaMeta }
  | { tipo: 'NENHUM' };

const EVENTOS_REAUTORIZACAO = new Set([
  'PARTNER_APP_UNINSTALLED',
  'PARTNER_REMOVED',
  'ACCOUNT_DELETED',
  'ACCOUNT_OFFBOARDED',
]);

/** `Map`, não objeto: um estado como `toString` não pode achar propriedade herdada. */
const SITUACAO_POR_BANIMENTO: ReadonlyMap<string, SituacaoContaMeta> = new Map([
  ['DISABLE', 'BANIDA'],
  ['SCHEDULE_FOR_DISABLE', 'BANIMENTO_AGENDADO'],
  ['REINSTATE', 'NORMAL'],
]);

export function efeitoAtualizacaoConta(
  evento: string,
  estadoBanimento: string | null,
): EfeitoContaMeta {
  if (EVENTOS_REAUTORIZACAO.has(evento)) return { tipo: 'REAUTORIZAR', motivo: evento };
  if (evento === 'ACCOUNT_RESTRICTION') return { tipo: 'SITUACAO', situacao: 'RESTRITA' };
  if (evento === 'ACCOUNT_RECONNECTED') return { tipo: 'SITUACAO', situacao: 'NORMAL' };
  if (evento === 'DISABLED_UPDATE' && estadoBanimento !== null) {
    const situacao = SITUACAO_POR_BANIMENTO.get(estadoBanimento);
    if (situacao !== undefined) return { tipo: 'SITUACAO', situacao };
  }
  return { tipo: 'NENHUM' };
}

/** Só os dígitos de um telefone (`+55 11 98842-7301` → `5511988427301`), para comparar. */
export function digitosTelefone(numero: string): string {
  return numero.replace(/\D/g, '');
}

/** Número sem o `+55` para o `phone_number` da Meta (o `cc` vai à parte). */
export function numeroSemCodigoPais(numeroE164: string): string {
  const digitos = digitosTelefone(numeroE164);
  return digitos.startsWith('55') ? digitos.slice(2) : digitos;
}

const MOTIVOS_RECUSA_NOME: Readonly<Record<string, string>> = {
  NAME_EMPLOYEE_ISSUE: 'o nome parece ser de um funcionário, não da empresa',
  NAME_INDIVIDUAL_ISSUE: 'o nome parece ser de uma pessoa, não da empresa',
  NAME_ENDCLIENT_NOTRELATED: 'o nome não tem relação clara com a empresa',
  NAME_FORMAT_UNACCEPTABLE: 'o formato do nome não é aceito pela Meta',
  NAME_NOT_CONSISTENT: 'o nome é diferente da marca da empresa',
};

/** `rejection_reason` do webhook `phone_number_name_update` em linguagem simples. */
export function motivoRecusaNome(codigo: string | null): string | null {
  if (codigo === null || codigo === 'NONE') return null;
  return MOTIVOS_RECUSA_NOME[codigo] ?? 'a Meta não informou o motivo';
}
