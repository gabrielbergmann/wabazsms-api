import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

export const CAMINHO_DOCS = 'v1/docs';
export const CAMINHO_OPENAPI_JSON = 'v1/openapi.json';

/** Esquema de segurança das rotas `/v1/publica` (spec 009, RF29): `security: [{ chaveApi: [] }]`. */
export const ESQUEMA_SEGURANCA_CHAVE_API = 'chaveApi';

/** Esquema de segurança das rotas `/v1/extensao` que leem com a sessão da extensão (spec 012). */
export const ESQUEMA_SEGURANCA_EXTENSAO = 'sessaoExtensao';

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
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        description: 'Token da sessão da extensão de navegador (só leitura dos códigos).',
      },
      ESQUEMA_SEGURANCA_EXTENSAO,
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

/** O que vai para a documentação pública: rotas por prefixo e esquemas sem rota que os cite. */
export interface RecorteDocumentoPublico {
  prefixoRotas: string;
  esquemasExtras?: readonly string[];
}

const PREFIXO_REFERENCIA = '#/components/';

function coletarReferencias(valor: unknown, destino: Set<string>): void {
  if (Array.isArray(valor)) {
    for (const item of valor) coletarReferencias(item, destino);
    return;
  }
  if (valor === null || typeof valor !== 'object') return;
  for (const [chave, item] of Object.entries(valor)) {
    if (chave === '$ref' && typeof item === 'string' && item.startsWith(PREFIXO_REFERENCIA)) {
      destino.add(item.slice(PREFIXO_REFERENCIA.length));
    } else {
      coletarReferencias(item, destino);
    }
  }
}

/**
 * Recorte publicado em `/v1/docs` (ADR-001.25): só as rotas do prefixo, os componentes que elas
 * usam (de forma transitiva), o `ProblemaDetalhado`, os esquemas extras, as tags usadas e o
 * esquema de segurança `chaveApi`. O documento completo continua no `openapi.json` exportado,
 * que é a fonte do Orval do app.
 */
export function recortarDocumentoPublico(
  documento: OpenAPIObject,
  recorte: RecorteDocumentoPublico,
): OpenAPIObject {
  const paths = Object.fromEntries(
    Object.entries(documento.paths).filter(([caminho]) => caminho.startsWith(recorte.prefixoRotas)),
  );
  const componentes = (documento.components ?? {}) as Record<string, Record<string, unknown>>;
  const usados = new Set<string>(
    ['ProblemaDetalhado', ...(recorte.esquemasExtras ?? [])].map((nome) => `schemas/${nome}`),
  );
  coletarReferencias(paths, usados);
  const pendentes = [...usados];
  while (pendentes.length > 0) {
    const [tipo, nome] = (pendentes.pop() ?? '').split('/');
    const novos = new Set<string>();
    coletarReferencias(componentes[tipo ?? '']?.[nome ?? ''], novos);
    for (const referencia of novos) {
      if (!usados.has(referencia)) {
        usados.add(referencia);
        pendentes.push(referencia);
      }
    }
  }
  const componentesPublicos: Record<string, Record<string, unknown>> = {};
  for (const referencia of usados) {
    const [tipo, nome] = referencia.split('/');
    const item = componentes[tipo ?? '']?.[nome ?? ''];
    if (tipo === undefined || nome === undefined || item === undefined) continue;
    componentesPublicos[tipo] = { ...componentesPublicos[tipo], [nome]: item };
  }
  const esquemaChave = documento.components?.securitySchemes?.[ESQUEMA_SEGURANCA_CHAVE_API];
  if (esquemaChave !== undefined) {
    componentesPublicos['securitySchemes'] = { [ESQUEMA_SEGURANCA_CHAVE_API]: esquemaChave };
  }
  const tagsUsadas = new Set(
    Object.values(paths).flatMap((operacoes) =>
      Object.values(operacoes as Record<string, { tags?: string[] }>).flatMap(
        (operacao) => operacao.tags ?? [],
      ),
    ),
  );
  return {
    ...documento,
    paths,
    components: componentesPublicos,
    tags: (documento.tags ?? []).filter((tag) => tagsUsadas.has(tag.name)),
  };
}

/**
 * Serve `GET /v1/openapi.json` e a interface em `/v1/docs` (RF30) só com o recorte público
 * (ADR-001.25): a documentação é aberta a qualquer pessoa e não deve mapear o painel interno.
 */
export function configurarOpenApi(
  app: INestApplication,
  complementos: readonly ComplementoOpenApi[],
  recorte: RecorteDocumentoPublico,
): void {
  const documento = recortarDocumentoPublico(criarDocumentoOpenApi(app, complementos), recorte);
  SwaggerModule.setup(CAMINHO_DOCS, app, () => documento, {
    jsonDocumentUrl: CAMINHO_OPENAPI_JSON,
    raw: ['json'],
  });
}
