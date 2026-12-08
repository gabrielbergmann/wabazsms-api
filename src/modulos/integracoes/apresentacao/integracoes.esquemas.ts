import { z } from 'zod';
import {
  MOTIVOS_CANCELAMENTO_PUBLICO,
  NIVEIS_PEDIDO_PUBLICO,
  ORIGENS_PEDIDO_PUBLICO,
  STATUS_PEDIDO_PUBLICO,
  TIPOS_EVENTO_PEDIDO_PUBLICO,
} from '../aplicacao/contratos-publicos';
import { NOME_CHAVE_MAXIMO, NOME_CHAVE_MINIMO } from '../dominio/chave-api.entidade';
import { STATUS_ENTREGA_WEBHOOK } from '../dominio/entrega-webhook.entidade';
import { ESCOPOS_CHAVE_API } from '../dominio/escopo-chave-api';
import { MAXIMO_IPS_PERMITIDOS } from '../dominio/lista-ips.valor';
import { TIPOS_EVENTO_ENTREGA, TIPOS_EVENTO_WEBHOOK } from '../dominio/tipo-evento-webhook';
import { DESCRICAO_WEBHOOK_MAXIMA } from '../dominio/webhook-saida.entidade';

// Entradas e contratos de resposta da spec 009: gestão de chaves e webhooks (sessão, Admin) e
// rotas públicas `/v1/publica` (chave de API). Nenhuma resposta leva segredo, hash ou nome de
// fornecedor; o segredo da chave e o do webhook aparecem só na resposta que os cria.

const dataIso = z.iso.datetime();
const escopo = z.enum(ESCOPOS_CHAVE_API);
const tipoEvento = z.enum(TIPOS_EVENTO_WEBHOOK);
const pagina = z.coerce.number().int().min(1).default(1);
const tamanho = z.coerce.number().int().min(1).max(100).default(20);

export const idEsquema = z.object({ id: z.uuid() });
export type IdEntrada = z.infer<typeof idEsquema>;

export const idEntregaEsquema = z.object({ id: z.uuid(), entregaId: z.uuid() });
export type IdEntregaEntrada = z.infer<typeof idEntregaEsquema>;

// ---------------------------------------------------------------- chaves de API (RF01 a RF04)

export const criarChaveApiEsquema = z
  .strictObject({
    nome: z.string().trim().min(NOME_CHAVE_MINIMO).max(NOME_CHAVE_MAXIMO),
    escopos: z.array(escopo).min(1).max(ESCOPOS_CHAVE_API.length),
    ipsPermitidos: z.array(z.string().max(64)).max(MAXIMO_IPS_PERMITIDOS).optional(),
  })
  .meta({ id: 'CriarChaveApiEntrada' });
export type CriarChaveApiEntrada = z.infer<typeof criarChaveApiEsquema>;

const camposChave = {
  id: z.uuid(),
  nome: z.string(),
  prefixo: z.string().meta({ example: 'wsms_3f9a1c2b7d40' }),
  escopos: z.array(escopo),
  ipsPermitidos: z.array(z.string()),
};

export const chaveApiRespostaEsquema = z
  .object({
    ...camposChave,
    situacao: z.enum(['ATIVA', 'REVOGADA']),
    criadaPor: z.object({ id: z.uuid(), nome: z.string() }),
    criadaEm: dataIso,
    revogadaEm: dataIso.nullable(),
    ultimoUsoEm: dataIso.nullable(),
    ultimoUsoIp: z.string().nullable(),
  })
  .meta({ id: 'ChaveApi' });
export type ChaveApiResposta = z.infer<typeof chaveApiRespostaEsquema>;

export const listaChavesApiEsquema = z
  .object({ itens: z.array(chaveApiRespostaEsquema) })
  .meta({ id: 'ListaChavesApi' });
export type ListaChavesApiResposta = z.infer<typeof listaChavesApiEsquema>;

export const chaveApiCriadaEsquema = z
  .object({
    ...camposChave,
    chave: z.string().meta({
      description: 'Chave completa `wsms_<prefixo>_<segredo>`. Mostrada só nesta resposta.',
    }),
    criadaEm: dataIso,
    aviso: z.string(),
  })
  .meta({ id: 'ChaveApiCriada' });
export type ChaveApiCriadaResposta = z.infer<typeof chaveApiCriadaEsquema>;

// ---------------------------------------------------------------- webhooks (RF17 a RF26)

export const criarWebhookEsquema = z
  .strictObject({
    url: z.string().min(1),
    descricao: z.string().max(DESCRICAO_WEBHOOK_MAXIMA).nullable().optional(),
    eventos: z.array(tipoEvento).min(1).max(TIPOS_EVENTO_WEBHOOK.length),
  })
  .meta({ id: 'CriarWebhookEntrada' });
export type CriarWebhookEntrada = z.infer<typeof criarWebhookEsquema>;

export const atualizarWebhookEsquema = z
  .strictObject({
    url: z.string().min(1).optional(),
    descricao: z.string().max(DESCRICAO_WEBHOOK_MAXIMA).nullable().optional(),
    eventos: z.array(tipoEvento).min(1).max(TIPOS_EVENTO_WEBHOOK.length).optional(),
    ativo: z.boolean().optional(),
  })
  .meta({ id: 'AtualizarWebhookEntrada' });
export type AtualizarWebhookEntrada = z.infer<typeof atualizarWebhookEsquema>;

const camposWebhook = {
  id: z.uuid(),
  url: z.string(),
  descricao: z.string().nullable(),
  eventos: z.array(tipoEvento),
  ativo: z.boolean(),
  falhasSeguidas: z.number().int(),
  desativadoMotivo: z.string().nullable(),
  desativadoEm: dataIso.nullable(),
  criadoEm: dataIso,
  atualizadoEm: dataIso,
};

const segredoWebhook = z.string().meta({
  description: 'Segredo `whsec_...` da assinatura. Mostrado só nesta resposta.',
});

export const webhookRespostaEsquema = z.object(camposWebhook).meta({ id: 'Webhook' });
export type WebhookResposta = z.infer<typeof webhookRespostaEsquema>;

export const listaWebhooksEsquema = z
  .object({ itens: z.array(webhookRespostaEsquema) })
  .meta({ id: 'ListaWebhooks' });
export type ListaWebhooksResposta = z.infer<typeof listaWebhooksEsquema>;

export const webhookCriadoEsquema = z
  .object({ ...camposWebhook, segredo: segredoWebhook })
  .meta({ id: 'WebhookCriado' });
export type WebhookCriadoResposta = z.infer<typeof webhookCriadoEsquema>;

export const segredoWebhookEsquema = z
  .object({ segredo: segredoWebhook })
  .meta({ id: 'SegredoWebhook' });
export type SegredoWebhookResposta = z.infer<typeof segredoWebhookEsquema>;

export const entregaAceitaEsquema = z
  .object({ entregaId: z.uuid() })
  .meta({ id: 'EntregaWebhookAceita' });
export type EntregaAceitaResposta = z.infer<typeof entregaAceitaEsquema>;

export const listarEntregasEsquema = z.object({
  status: z.enum(STATUS_ENTREGA_WEBHOOK).optional(),
  tipoEvento: z.enum(TIPOS_EVENTO_ENTREGA).optional(),
  pagina,
  tamanho,
});
export type ListarEntregasEntrada = z.infer<typeof listarEntregasEsquema>;

const camposEntrega = {
  id: z.uuid(),
  webhookId: z.uuid(),
  eventoId: z.uuid(),
  tipoEvento: z.enum(TIPOS_EVENTO_ENTREGA),
  status: z.enum(STATUS_ENTREGA_WEBHOOK),
  tentativas: z.number().int(),
  reenvios: z.number().int(),
  ultimoStatusHttp: z.number().int().nullable(),
  ultimoErro: z.string().nullable(),
  entregueEm: dataIso.nullable(),
  criadoEm: dataIso,
  atualizadoEm: dataIso,
};

export const entregaWebhookResumoEsquema = z
  .object(camposEntrega)
  .meta({ id: 'EntregaWebhookResumo' });
export type EntregaWebhookResumoResposta = z.infer<typeof entregaWebhookResumoEsquema>;

export const paginaEntregasWebhookEsquema = z
  .object({
    itens: z.array(entregaWebhookResumoEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaEntregasWebhook' });
export type PaginaEntregasWebhookResposta = z.infer<typeof paginaEntregasWebhookEsquema>;

export const entregaWebhookDetalheEsquema = z
  .object({
    ...camposEntrega,
    corpo: z.string().meta({ description: 'Corpo exato enviado e assinado (JSON em texto).' }),
    historicoTentativas: z.array(
      z.object({
        numero: z.number().int(),
        statusHttp: z.number().int().nullable(),
        duracaoMs: z.number().int(),
        erro: z.string().nullable(),
        iniciadaEm: dataIso,
      }),
    ),
  })
  .meta({ id: 'EntregaWebhookDetalhe' });
export type EntregaWebhookDetalheResposta = z.infer<typeof entregaWebhookDetalheEsquema>;

// ---------------------------------------------------------------- rotas públicas (RF13, RF14)

const nivel = z.enum(NIVEIS_PEDIDO_PUBLICO);
const statusPedido = z.enum(STATUS_PEDIDO_PUBLICO);
const dia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Use o formato AAAA-MM-DD.' })
  .optional();
/** `status=AGUARDANDO_CODIGO,CODIGO_RECEBIDO` (lista separada por vírgula, como na 006). */
const listaStatus = z
  .string()
  .transform((texto) => texto.split(',').map((parte) => parte.trim()))
  .pipe(z.array(statusPedido).min(1))
  .optional();

/** Só `{ nivel }`: campo desconhecido (ex.: `ativacaoWaba`) é recusado. */
export const criarPedidoPublicoEsquema = z
  .strictObject({ nivel })
  .meta({ id: 'CriarPedidoPublicoEntrada' });
export type CriarPedidoPublicoEntrada = z.infer<typeof criarPedidoPublicoEsquema>;

export const listarPedidosPublicosEsquema = z.object({
  pagina,
  tamanho,
  status: listaStatus,
  nivel: nivel.optional(),
  de: dia,
  ate: dia,
});
export type ListarPedidosPublicosEntrada = z.infer<typeof listarPedidosPublicosEsquema>;

const criadoPor = z.object({ usuarioId: z.uuid(), nome: z.string() });
const origem = z.enum(ORIGENS_PEDIDO_PUBLICO);

export const pedidoResumoPublicoEsquema = z
  .object({
    id: z.uuid(),
    nivel,
    status: statusPedido,
    precoCentavos: z.number().int(),
    numeroTelefone: z.string().nullable(),
    codigoRecebido: z.string().nullable(),
    criadoPor,
    origem,
    criadoEm: dataIso,
    finalizadoEm: dataIso.nullable(),
  })
  .meta({ id: 'PedidoResumoPublico' });

/** Mesmo contrato do `PedidoDetalhe` da 006 (conferido por `integracoes.contratos.spec.ts`). */
export const pedidoPublicoEsquema = z
  .object({
    id: z.uuid(),
    nivel,
    status: statusPedido,
    motivoCancelamento: z.enum(MOTIVOS_CANCELAMENTO_PUBLICO).nullable(),
    precoCentavos: z.number().int(),
    numeroTelefone: z.string().nullable(),
    codigoRecebido: z.string().nullable(),
    codigoRecebidoEm: dataIso.nullable(),
    codigoApagado: z.boolean(),
    janelaExpiraEm: dataIso,
    tentativaPrazoEm: dataIso.nullable(),
    cancelavelApos: dataIso.nullable(),
    podeCancelar: z.boolean(),
    podeSolicitarNovoSms: z.boolean(),
    tentativaAtual: z.number().int(),
    tentativasMaximas: z.number().int(),
    criadoPor,
    origem,
    ativacaoWaba: z.object({ wabaId: z.uuid(), nomeExibicao: z.string() }).nullable(),
    estorno: z.object({ valorCentavos: z.number().int(), estornadoEm: dataIso }).nullable(),
    linhaDoTempo: z.array(
      z.object({
        tipo: z.enum(TIPOS_EVENTO_PEDIDO_PUBLICO),
        ocorridoEm: dataIso,
        descricao: z.string(),
      }),
    ),
    criadoEm: dataIso,
    atualizadoEm: dataIso,
    finalizadoEm: dataIso.nullable(),
  })
  .meta({ id: 'PedidoPublico' });

export const paginaPedidosPublicosEsquema = z
  .object({
    itens: z.array(pedidoResumoPublicoEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaPedidosPublicos' });

export const precosPublicosEsquema = z
  .object({
    itens: z.array(
      z.object({ nivel, precoCentavos: z.number().int().nullable(), disponivel: z.boolean() }),
    ),
  })
  .meta({ id: 'PrecosPublicos' });

export const saldoPublicoEsquema = z
  .object({
    saldoDisponivelCentavos: z.number().int(),
    saldoReservadoCentavos: z.number().int(),
  })
  .meta({ id: 'SaldoPublico' });
