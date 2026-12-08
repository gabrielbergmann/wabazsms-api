import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

/**
 * Status HTTP de cada código de erro documentado nas rotas da plataforma (spec 010, Erros): os
 * desta spec, os dos donos que as rotas repassam e os transversais da 001 e da 003. O status
 * segue o tipo do `ErroDominio` (ADR-001.4 da 001).
 */
const STATUS_DO_ERRO = {
  VALIDACAO_ENTRADA_INVALIDA: 400,
  PLATAFORMA_MOTIVO_OBRIGATORIO: 400,
  PLATAFORMA_AJUSTE_INVALIDO: 400,
  PLATAFORMA_PERIODO_INVALIDO: 400,
  PLATAFORMA_COTACAO_INVALIDA: 400,
  PLATAFORMA_PRECO_INVALIDO: 400,
  PROVEDORES_CONFIGURACAO_INVALIDA: 400,
  IDEMPOTENCIA_CHAVE_AUSENTE: 400,
  IDEMPOTENCIA_CHAVE_INVALIDA: 400,
  IDEMPOTENCIA_ESCOPO_INVALIDO: 400,
  IDENTIDADE_NAO_AUTENTICADO: 401,
  PLATAFORMA_ACESSO_NEGADO: 403,
  PLATAFORMA_SOMENTE_LEITURA: 403,
  ACESSO_SEGUNDO_FATOR_OBRIGATORIO: 403,
  PLATAFORMA_ORGANIZACAO_NAO_ENCONTRADA: 404,
  PLATAFORMA_USUARIO_NAO_ENCONTRADO: 404,
  PLATAFORMA_PEDIDO_NAO_ENCONTRADO: 404,
  PLATAFORMA_PROVEDOR_NAO_ENCONTRADO: 404,
  PLATAFORMA_LANDING_NAO_ENCONTRADA: 404,
  IDEMPOTENCIA_CORPO_DIFERENTE: 409,
  IDEMPOTENCIA_EM_PROCESSAMENTO: 409,
  PLATAFORMA_USUARIO_PROTEGIDO: 422,
  PLATAFORMA_AJUSTE_ACIMA_DO_LIMITE: 422,
  PLATAFORMA_ESTORNO_INVALIDO: 422,
  CARTEIRA_SALDO_INSUFICIENTE: 422,
  PROVEDORES_CREDENCIAL_AUSENTE: 422,
  PROVEDORES_SIMULADO_EM_PRODUCAO: 422,
  LIMITE_REQUISICOES_EXCEDIDO: 429,
} as const;

export type CodigoErroPlataforma = keyof typeof STATUS_DO_ERRO;

/** Erros de toda rota `/v1/plataforma` (sessão, perfil e 2FA; RF01 a RF03). */
export const ERROS_ACESSO_PLATAFORMA: readonly CodigoErroPlataforma[] = [
  'IDENTIDADE_NAO_AUTENTICADO',
  'PLATAFORMA_ACESSO_NEGADO',
  'ACESSO_SEGUNDO_FATOR_OBRIGATORIO',
];

/** Erros a mais das rotas que mudam estado (Suporte só lê; limite por usuário, RF04). */
export const ERROS_ESCRITA_PLATAFORMA: readonly CodigoErroPlataforma[] = [
  'VALIDACAO_ENTRADA_INVALIDA',
  'PLATAFORMA_SOMENTE_LEITURA',
  'LIMITE_REQUISICOES_EXCEDIDO',
];

/** Erros do `Idempotency-Key` com escopo na organização do caminho (ADR-005). */
export const ERROS_IDEMPOTENCIA: readonly CodigoErroPlataforma[] = [
  'IDEMPOTENCIA_CHAVE_AUSENTE',
  'IDEMPOTENCIA_CHAVE_INVALIDA',
  'IDEMPOTENCIA_ESCOPO_INVALIDO',
  'IDEMPOTENCIA_CORPO_DIFERENTE',
  'IDEMPOTENCIA_EM_PROCESSAMENTO',
];

/**
 * Documenta as respostas de erro da rota no OpenAPI, agrupadas por status, com o esquema
 * `ProblemaDetalhado` e a lista de códigos possíveis na descrição.
 */
export function RespostasErro(
  ...codigos: readonly (CodigoErroPlataforma | readonly CodigoErroPlataforma[])[]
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
