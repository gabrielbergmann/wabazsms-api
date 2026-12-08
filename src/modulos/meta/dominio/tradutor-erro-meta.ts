import type { FalhaMeta } from './falha-meta';

/** Chamada à Meta que pode falhar numa ativação ou fora dela (conexão, sincronização). */
export type OperacaoMeta =
  'ADICIONAR_NUMERO' | 'PEDIR_CODIGO' | 'CONFIRMAR_CODIGO' | 'REGISTRAR_NUMERO' | 'GESTAO';

/**
 * - `TRANSITORIA`: repetir com espera crescente (RF21).
 * - `REAUTORIZACAO`: token ou permissão da BM perdidos (RF11).
 * - `JA_EXISTE`: o número já está na WABA (`2388012`): buscar o id e seguir.
 * - `JA_VERIFICADO`: o número já foi verificado (`136024`): pular para o registro.
 * - `PERMANENTE`: encerrar com mensagem simples.
 */
export type FalhaMetaTraduzida =
  | {
      classe: 'TRANSITORIA' | 'PERMANENTE';
      /** Código gravado na ativação (`erro_codigo`); nunca o texto da Meta. */
      codigoErro: CodigoErroAtivacao;
      /** Código numérico da Meta, só para o suporte (`erro_meta_codigo`). */
      codigoMeta: number | null;
    }
  | { classe: 'REAUTORIZACAO'; motivo: 'TOKEN_INVALIDO' | 'PERMISSAO_REMOVIDA'; codigoMeta: number }
  | { classe: 'JA_EXISTE' | 'JA_VERIFICADO'; codigoMeta: number };

/** Mensagens simples gravadas na ativação (RF19, RF20, RF24). */
export const MENSAGENS_ATIVACAO = {
  META_NUMERO_RECUSADO:
    'A Meta não aceitou este número na sua WABA. Confira o nome de exibição e tente de novo.',
  META_NUMERO_JA_NO_WHATSAPP:
    'Este número já está em uso no WhatsApp e a Meta não aceita ativá-lo na WABA. Use o número sem a ativação.',
  META_CODIGO_RECUSADO:
    'O código foi entregue, mas a Meta não confirmou o número. O valor do pedido não é devolvido porque o código chegou. Fale com o suporte se precisar.',
  META_REGISTRO_RECUSADO:
    'O número foi confirmado, mas a Meta não concluiu o registro. O valor do pedido não é devolvido porque o código chegou. Fale com o suporte se precisar.',
  META_PERMISSAO_AUSENTE:
    'O app do WabazSMS ainda não tem a permissão da Meta para registrar números. Fale com o suporte.',
  META_LIMITE_REGISTROS:
    'A Meta bloqueou novos registros deste número por 72 horas por excesso de tentativas. Fale com o suporte.',
  META_ATIVACAO_PEDIDO_SEM_CODIGO:
    'O pedido terminou sem o código da Meta, então o número não foi ativado na WABA. O valor do pedido segue as regras normais.',
  META_ATIVACAO_PRAZO_ESGOTADO:
    'A ativação passou do prazo máximo sem terminar e foi encerrada. Fale com o suporte se precisar.',
  META_INDISPONIVEL:
    'A Meta não respondeu depois de várias tentativas e a ativação foi encerrada. Fale com o suporte se precisar.',
  META_REQUISICAO_RECUSADA: 'A Meta recusou a consulta. Tente sincronizar de novo mais tarde.',
} as const;

export type CodigoErroAtivacao = keyof typeof MENSAGENS_ATIVACAO;

/** Códigos do guia: limite de chamadas do app (`4`) e da WABA ou da API de gestão. */
const CODIGOS_TRANSITORIOS = new Set([4, 80007, 80008]);
/** Token expirado ou invalidado. */
const CODIGOS_TOKEN = new Set([0, 190]);
/** `2494064`: número já registrado no WhatsApp (erros do Embedded Signup; não confirmado aqui). */
const NUMERO_JA_NO_WHATSAPP = 2494064;
const REGISTROS_DEMAIS = 133016;

function permissaoAusente(codigo: number): boolean {
  return codigo === 10 || (codigo >= 200 && codigo <= 299);
}

function permanente(operacao: OperacaoMeta, codigo: number | null): CodigoErroAtivacao {
  switch (operacao) {
    case 'ADICIONAR_NUMERO':
    case 'PEDIR_CODIGO':
      return codigo === NUMERO_JA_NO_WHATSAPP
        ? 'META_NUMERO_JA_NO_WHATSAPP'
        : 'META_NUMERO_RECUSADO';
    case 'CONFIRMAR_CODIGO':
      return 'META_CODIGO_RECUSADO';
    case 'REGISTRAR_NUMERO':
      return codigo === REGISTROS_DEMAIS ? 'META_LIMITE_REGISTROS' : 'META_REGISTRO_RECUSADO';
    case 'GESTAO':
      return 'META_REQUISICAO_RECUSADA';
  }
}

/**
 * Tradutor dos erros da Graph API (guia `meta-whatsapp.md`, "Erros comuns"). Transitório:
 * rede, tempo esgotado, HTTP 429 ou 5xx e os códigos `4`, `80007` e `80008` (RF21). Token
 * (`0`, `190`) e permissão (`10`, `200` a `299`) exigem reautorização (RF11), menos no
 * `register`, onde a permissão ausente é a `whatsapp_business_messaging` (DP-12).
 */
export function traduzirFalhaMeta(falha: FalhaMeta, operacao: OperacaoMeta): FalhaMetaTraduzida {
  const { codigo, statusHttp } = falha;
  if (
    statusHttp === null ||
    statusHttp === 429 ||
    statusHttp >= 500 ||
    (codigo !== null && CODIGOS_TRANSITORIOS.has(codigo))
  ) {
    return { classe: 'TRANSITORIA', codigoErro: 'META_INDISPONIVEL', codigoMeta: codigo };
  }
  if (codigo !== null && CODIGOS_TOKEN.has(codigo)) {
    return { classe: 'REAUTORIZACAO', motivo: 'TOKEN_INVALIDO', codigoMeta: codigo };
  }
  if (codigo !== null && permissaoAusente(codigo)) {
    return operacao === 'REGISTRAR_NUMERO'
      ? { classe: 'PERMANENTE', codigoErro: 'META_PERMISSAO_AUSENTE', codigoMeta: codigo }
      : { classe: 'REAUTORIZACAO', motivo: 'PERMISSAO_REMOVIDA', codigoMeta: codigo };
  }
  if (operacao === 'ADICIONAR_NUMERO' && codigo === 2388012) {
    return { classe: 'JA_EXISTE', codigoMeta: codigo };
  }
  if (operacao === 'PEDIR_CODIGO' && codigo === 136024) {
    return { classe: 'JA_VERIFICADO', codigoMeta: codigo };
  }
  return { classe: 'PERMANENTE', codigoErro: permanente(operacao, codigo), codigoMeta: codigo };
}

/** Tentativas por etapa (RF21): no registro, no máximo 3 (limite de 10 em 72 h da Meta). */
export function tentativasMaximas(operacao: OperacaoMeta, configuradas: number): number {
  return operacao === 'REGISTRAR_NUMERO' ? Math.min(3, configuradas) : configuradas;
}

const ESPERA_INICIAL_MS = 30_000;
const ESPERA_MAXIMA_MS = 15 * 60_000;

/** Espera crescente antes da tentativa seguinte: 30 s, 60 s, 120 s... até 15 min. */
export function esperaAntesDaTentativa(tentativasFeitas: number): number {
  return Math.min(ESPERA_INICIAL_MS * 2 ** Math.max(0, tentativasFeitas - 1), ESPERA_MAXIMA_MS);
}
