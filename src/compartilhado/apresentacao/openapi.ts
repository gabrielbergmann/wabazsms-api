import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

export const CAMINHO_DOCS = 'v1/docs';
export const CAMINHO_OPENAPI_JSON = 'v1/openapi.json';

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
export function criarDocumentoOpenApi(app: INestApplication): OpenAPIObject {
  const configuracao = new DocumentBuilder()
    .setTitle('WabazSMS API')
    .setDescription(
      'API do WabazSMS. Erros em Problem Details (application/problem+json); dinheiro em centavos; datas ISO 8601 UTC; ids UUID v7.',
    )
    .setVersion('1')
    .addCookieAuth('wabazsms_sessao')
    .addBearerAuth({ type: 'http', scheme: 'bearer', description: 'Chave da API pública' })
    .build();
  const documento = SwaggerModule.createDocument(app, configuracao);
  documento.components = {
    ...documento.components,
    schemas: { ...documento.components?.schemas, ProblemaDetalhado: ESQUEMA_PROBLEMA },
  };
  return documento;
}

/** Serve `GET /v1/openapi.json` e a interface em `/v1/docs` (RF30). */
export function configurarOpenApi(app: INestApplication): void {
  const documento = criarDocumentoOpenApi(app);
  SwaggerModule.setup(CAMINHO_DOCS, app, () => documento, {
    jsonDocumentUrl: CAMINHO_OPENAPI_JSON,
    raw: ['json'],
  });
}
