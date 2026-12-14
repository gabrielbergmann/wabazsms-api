import type { OpenAPIObject } from '@nestjs/swagger';
import type { ComplementoOpenApi } from '../../../compartilhado/apresentacao/openapi';
import { USER_AGENT_WEBHOOKS } from '../aplicacao/casos-de-uso/entregar-webhook.caso-de-uso';
import { NIVEIS_PEDIDO_PUBLICO, STATUS_PEDIDO_PUBLICO } from '../aplicacao/contratos-publicos';
import { MENSAGEM_EVENTO_TESTE } from '../dominio/corpo-evento-webhook';
import { TIPOS_EVENTO_ENTREGA } from '../dominio/tipo-evento-webhook';

type EsquemaOpenApi = NonNullable<NonNullable<OpenAPIObject['components']>['schemas']>[string];

export const TAG_API_PUBLICA = 'API pública';
/** Esquema sem rota que o receba: entra à mão no recorte público do OpenAPI. */
export const NOME_ESQUEMA_EVENTO_WEBHOOK = 'EventoWebhook';

/** Algoritmo de verificação recomendado ao integrador (spec 009, Contratos; ADR-004). */
export const VERIFICACAO_ASSINATURA_WEBHOOK = [
  '**Webhooks de saída.** Cada evento é enviado por `POST` com corpo JSON (esquema `EventoWebhook`) e os cabeçalhos',
  `\`Content-Type: application/json\`, \`User-Agent: ${USER_AGENT_WEBHOOKS}\`, \`X-WabazSMS-Evento\` (tipo),`,
  '`X-WabazSMS-Evento-Id` (id do evento, igual em todas as tentativas e reenvios), `X-WabazSMS-Entrega-Id`,',
  '`X-WabazSMS-Timestamp` (segundos Unix) e `X-WabazSMS-Assinatura: v1=<hex>`.',
  '',
  '**Verificação da assinatura:**',
  '1. Leia o corpo bruto da requisição, sem reformatar o JSON.',
  '2. Calcule `HMAC-SHA256(segredo, X-WabazSMS-Timestamp + "." + corpoBruto)` em hexadecimal, usando o segredo `whsec_...` inteiro como chave.',
  '3. Compare com o valor depois de `v1=` em tempo constante.',
  '4. Recuse carimbo com mais de 5 minutos de diferença do seu relógio.',
  '5. Descarte `X-WabazSMS-Evento-Id` já processado (a entrega é "pelo menos uma vez").',
  '',
  'Só resposta 2xx dentro do tempo limite (padrão 10 s) conta como entregue; redirecionamento não é seguido. Sem sucesso, o WabazSMS tenta de novo com espera exponencial (padrão: 8 tentativas a partir de 30 s).',
].join('\n');

const dataIso: EsquemaOpenApi = { type: 'string', format: 'date-time' };

const PEDIDO_EVENTO: EsquemaOpenApi = {
  type: 'object',
  required: [
    'id',
    'nivel',
    'status',
    'numeroTelefone',
    'precoCentavos',
    'criadoEm',
    'atualizadoEm',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    nivel: { type: 'string', enum: [...NIVEIS_PEDIDO_PUBLICO] },
    status: { type: 'string', enum: [...STATUS_PEDIDO_PUBLICO] },
    numeroTelefone: { type: 'string', nullable: true, example: '+5511988427310' },
    codigoRecebido: {
      type: 'string',
      nullable: true,
      description: 'Só no evento `pedido.codigo_recebido`.',
      example: '482915',
    },
    precoCentavos: { type: 'integer', example: 1300 },
    criadoEm: dataIso,
    atualizadoEm: dataIso,
  },
};

const ESQUEMA_EVENTO_WEBHOOK: EsquemaOpenApi = {
  type: 'object',
  description: VERIFICACAO_ASSINATURA_WEBHOOK,
  required: ['id', 'tipo', 'criadoEm', 'organizacaoId', 'dados'],
  properties: {
    id: {
      type: 'string',
      format: 'uuid',
      description: 'Id do evento (UUID v7), igual ao `X-WabazSMS-Evento-Id`.',
    },
    tipo: { type: 'string', enum: [...TIPOS_EVENTO_ENTREGA] },
    criadoEm: dataIso,
    organizacaoId: { type: 'string', format: 'uuid' },
    dados: {
      oneOf: [
        {
          type: 'object',
          title: 'pedido.*',
          required: ['pedido'],
          properties: { pedido: PEDIDO_EVENTO },
        },
        {
          type: 'object',
          title: 'carteira.recarga_confirmada',
          required: ['recarga', 'saldoDisponivelCentavos'],
          properties: {
            recarga: {
              type: 'object',
              required: ['id', 'valorCentavos', 'confirmadaEm'],
              properties: {
                id: { type: 'string', format: 'uuid' },
                valorCentavos: { type: 'integer' },
                confirmadaEm: dataIso,
              },
            },
            saldoDisponivelCentavos: { type: 'integer' },
          },
        },
        {
          type: 'object',
          title: 'webhook.teste',
          required: ['mensagem'],
          properties: { mensagem: { type: 'string', example: MENSAGEM_EVENTO_TESTE } },
        },
      ],
    },
  },
};

/**
 * RF29: o esquema `EventoWebhook` (o Swagger não o gera, porque nenhuma rota o recebe) e a
 * descrição da tag "API pública" com a verificação da assinatura.
 */
export const complementarOpenApiIntegracoes: ComplementoOpenApi = (documento) => {
  documento.components = {
    ...documento.components,
    schemas: {
      ...documento.components?.schemas,
      [NOME_ESQUEMA_EVENTO_WEBHOOK]: ESQUEMA_EVENTO_WEBHOOK,
    },
  };
  const tags = (documento.tags ?? []).filter((tag) => tag.name !== TAG_API_PUBLICA);
  documento.tags = [
    ...tags,
    {
      name: TAG_API_PUBLICA,
      description: [
        'Rotas `/v1/publica` com `Authorization: Bearer <chave>` (esquema `chaveApi`). Rotas que movimentam dinheiro exigem `Idempotency-Key`.',
        '',
        VERIFICACAO_ASSINATURA_WEBHOOK,
      ].join('\n'),
    },
  ];
};
