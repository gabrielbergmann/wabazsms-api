import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

/**
 * Status HTTP de cada código de erro documentado nas rotas da spec 009 (RF29): os desta spec, os
 * da 006 e da 004 que as rotas públicas repassam e os transversais da 001. O status segue o
 * tipo do `ErroDominio` (ADR-001.4 da 001).
 */
const STATUS_DO_ERRO = {
  VALIDACAO_ENTRADA_INVALIDA: 400,
  API_IPS_INVALIDOS: 400,
  WEBHOOK_URL_NAO_PERMITIDA: 400,
  IDEMPOTENCIA_CHAVE_AUSENTE: 400,
  IDEMPOTENCIA_CHAVE_INVALIDA: 400,
  API_CHAVE_AUSENTE: 401,
  API_CHAVE_INVALIDA: 401,
  API_IP_NAO_PERMITIDO: 403,
  API_ESCOPO_INSUFICIENTE: 403,
  ORGANIZACAO_BLOQUEADA: 403,
  API_CHAVE_NAO_ENCONTRADA: 404,
  WEBHOOK_NAO_ENCONTRADO: 404,
  WEBHOOK_ENTREGA_NAO_ENCONTRADA: 404,
  PEDIDO_NAO_ENCONTRADO: 404,
  IDEMPOTENCIA_CORPO_DIFERENTE: 409,
  IDEMPOTENCIA_EM_PROCESSAMENTO: 409,
  WEBHOOK_ENTREGA_EM_ANDAMENTO: 409,
  PEDIDO_CANCELAMENTO_NAO_PERMITIDO: 409,
  PEDIDO_CODIGO_JA_RECEBIDO: 409,
  API_LIMITE_CHAVES: 422,
  WEBHOOK_LIMITE: 422,
  WEBHOOK_INATIVO: 422,
  CARTEIRA_SALDO_INSUFICIENTE: 422,
  PEDIDO_NIVEL_INDISPONIVEL: 422,
  PEDIDO_LIMITE_EM_ANDAMENTO: 422,
  PEDIDO_CANCELAMENTO_ANTES_DO_TEMPO: 422,
  PEDIDO_NOVO_SMS_INDISPONIVEL: 422,
  LIMITE_REQUISICOES_EXCEDIDO: 429,
  PEDIDO_SEM_NUMERO_DISPONIVEL: 503,
} as const;

export type CodigoErroDocumentado = keyof typeof STATUS_DO_ERRO;

/** Erros que toda rota `/v1/publica` pode devolver na autenticação (RF06 a RF10). */
export const ERROS_AUTENTICACAO_CHAVE: readonly CodigoErroDocumentado[] = [
  'API_CHAVE_AUSENTE',
  'API_CHAVE_INVALIDA',
  'API_IP_NAO_PERMITIDO',
  'API_ESCOPO_INSUFICIENTE',
  'ORGANIZACAO_BLOQUEADA',
  'LIMITE_REQUISICOES_EXCEDIDO',
];

/**
 * Documenta as respostas de erro da rota no OpenAPI, agrupadas por status, com o esquema
 * `ProblemaDetalhado` e a lista de códigos possíveis na descrição.
 */
export function RespostasErro(
  ...codigos: readonly (CodigoErroDocumentado | readonly CodigoErroDocumentado[])[]
): MethodDecorator & ClassDecorator {
  const porStatus = new Map<number, string[]>();
  for (const codigo of codigos.flat()) {
    const status = STATUS_DO_ERRO[codigo];
    const lista = porStatus.get(status) ?? [];
    if (!lista.includes(codigo)) lista.push(codigo);
    porStatus.set(status, lista);
  }
  return applyDecorators(
    ...[...porStatus.entries()]
      .sort(([a], [b]) => a - b)
      .map(([status, lista]) =>
        ApiResponse({
          status,
          description: `Problem Details com \`codigo\`: ${lista.map((codigo) => `\`${codigo}\``).join(', ')}.`,
          content: {
            'application/problem+json': {
              schema: { $ref: '#/components/schemas/ProblemaDetalhado' },
            },
          },
        }),
      ),
  );
}
