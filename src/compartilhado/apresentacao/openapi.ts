import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

export const CAMINHO_DOCS = 'v1/docs';
export const CAMINHO_OPENAPI_JSON = 'v1/openapi.json';

/** Esquema de segurança das rotas `/v1/publica` (spec 009, RF29): `security: [{ chaveApi: [] }]`. */
export const ESQUEMA_SEGURANCA_CHAVE_API = 'chaveApi';

/**
 * Acréscimo de um módulo ao documento (esquemas e textos que o Swagger não gera dos
 * decorators, ex.: o evento de webhook da spec 009). O compartilhado não importa módulos: quem
 * monta a aplicação passa a lista.
 */
export type ComplementoOpenApi = (documento: OpenAPIObject) => void;

/** Componente reutilizável: respostas de erro referenciam `#/components/schemas/ProblemaDetalhado`. */
type EsquemaOpenApi = NonNullable<NonNullable<OpenAPIObject['components']>['schemas']>[string];

const ESQUEMA_PROBLEMA: EsquemaOpenApi = {
  type: 'object',
  required: ['type', 'title', 'status', 'detail', 'instance', 'codigo', 'rastreio'],
  properties: {
    type: { type: 'string', example: 'about:blank' },
    title: { type: 'string', example: 'Requisição inválida' },
    status: { type: 'integer', example: 400 },
    detail: { type: 'string', description: 'Mensagem amigável em português' },
    instance: { type: 'string', example: '/v1/pedidos' },
    codigo: { type: 'string', example: 'VALIDACAO_ENTRADA_INVALIDA' },
    rastreio: { type: 'string', description: 'Igual ao cabeçalho X-Request-Id' },
    faltaCentavos: {
      type: 'integer',
      description: 'Só em CARTEIRA_SALDO_INSUFICIENTE: quanto falta recarregar, em centavos',
    },
    erros: {
      type: 'array',
      items: {
        type: 'object',
        required: ['campo', 'mensagem'],
        properties: { campo: { type: 'string' }, mensagem: { type: 'string' } },
      },
    },
  },
};

/** Documento OpenAPI da API (fonte do Orval do app). */
export function criarDocumentoOpenApi(
  app: INestApplication,
  complementos: readonly ComplementoOpenApi[] = [],
): OpenAPIObject {
  const configuracao = new DocumentBuilder()
    .setTitle('WabazSMS API')
    .setDescription(
      'API do WabazSMS. Erros em Problem Details (application/problem+json); dinheiro em centavos; datas ISO 8601 UTC; ids UUID v7.',
    )
    .setVersion('1')
    .addCookieAuth('wabazsms_sessao')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'wsms_<prefixo>_<segredo>',
        description:
          'Chave da API pública no cabeçalho `Authorization: Bearer <chave>`. Criada pelo Admin da organização em Integrações; o segredo aparece uma única vez.',
      },
      ESQUEMA_SEGURANCA_CHAVE_API,
    )
    .build();
  const documento = SwaggerModule.createDocument(app, configuracao);
  documento.components = {
    ...documento.components,
    schemas: { ...documento.components?.schemas, ProblemaDetalhado: ESQUEMA_PROBLEMA },
  };
  for (const complementar of complementos) complementar(documento);
  return documento;
}

/** Serve `GET /v1/openapi.json` e a interface em `/v1/docs` (RF30). */
export function configurarOpenApi(
  app: INestApplication,
  complementos: readonly ComplementoOpenApi[] = [],
): void {
  const documento = criarDocumentoOpenApi(app, complementos);
  SwaggerModule.setup(CAMINHO_DOCS, app, () => documento, {
    jsonDocumentUrl: CAMINHO_OPENAPI_JSON,
    raw: ['json'],
  });
}
