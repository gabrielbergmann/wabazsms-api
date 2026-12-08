import { z } from 'zod';
import { TIPOS_EVENTO_PEDIDO } from '../dominio/evento-pedido';
import { NIVEIS_PEDIDO } from '../dominio/nivel';
import { MOTIVOS_CANCELAMENTO_PEDIDO, STATUS_PEDIDO } from '../dominio/pedido.entidade';

// Entradas e contratos de resposta de preços e pedidos (spec 006). Valores em centavos,
// inteiros. Nenhum campo identifica o fornecedor nem o custo (RNF05).

const nivel = z.enum(NIVEIS_PEDIDO);
const statusPedido = z.enum(STATUS_PEDIDO);
const dataIso = z.iso.datetime();
const dia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Use o formato AAAA-MM-DD.' })
  .optional();
/** `status=AGUARDANDO_CODIGO,CODIGO_RECEBIDO` (lista separada por vírgula). */
const listaStatus = z
  .string()
  .transform((texto) => texto.split(',').map((parte) => parte.trim()))
  .pipe(z.array(statusPedido).min(1))
  .optional();

export const idPedidoEsquema = z.object({ id: z.uuid() });
export type IdPedidoEntrada = z.infer<typeof idPedidoEsquema>;

export const criarPedidoEsquema = z
  .strictObject({
    nivel,
    aceiteVendaConcluida: z.boolean(),
    ativacaoWaba: z
      .strictObject({
        wabaId: z.uuid(),
        nomeExibicao: z
          .string()
          .trim()
          .min(3)
          .max(80)
          .regex(/^[^\r\n]*$/, { error: 'O nome de exibição não pode ter quebra de linha.' }),
      })
      .optional(),
  })
  .meta({ id: 'CriarPedidoEntrada' });
export type CriarPedidoEntrada = z.infer<typeof criarPedidoEsquema>;

export const listarPedidosEsquema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(100).default(20),
  status: listaStatus,
  nivel: nivel.optional(),
  de: dia,
  ate: dia,
  usuarioId: z.uuid().optional(),
});
export type ListarPedidosEntrada = z.infer<typeof listarPedidosEsquema>;

export const precosEsquema = z
  .object({
    itens: z.array(
      z.object({
        nivel,
        precoCentavos: z.number().int().nullable(),
        disponivel: z.boolean(),
        tentativasMaximas: z.number().int(),
        janelaMinutos: z.number().int(),
      }),
    ),
    avisoVendaConcluida: z.string(),
  })
  .meta({ id: 'Precos' });
export type PrecosResposta = z.infer<typeof precosEsquema>;

const criadoPorEsquema = z.object({ usuarioId: z.uuid(), nome: z.string() });
const origemEsquema = z.enum(['APP', 'API']);

export const pedidoResumoEsquema = z
  .object({
    id: z.uuid(),
    nivel,
    status: statusPedido,
    precoCentavos: z.number().int(),
    numeroTelefone: z.string().nullable(),
    codigoRecebido: z.string().nullable(),
    criadoPor: criadoPorEsquema,
    origem: origemEsquema,
    criadoEm: dataIso,
    finalizadoEm: dataIso.nullable(),
  })
  .meta({ id: 'PedidoResumo' });
export type PedidoResumoResposta = z.infer<typeof pedidoResumoEsquema>;

export const pedidoDetalheEsquema = z
  .object({
    id: z.uuid(),
    nivel,
    status: statusPedido,
    motivoCancelamento: z.enum(MOTIVOS_CANCELAMENTO_PEDIDO).nullable(),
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
    criadoPor: criadoPorEsquema,
    origem: origemEsquema,
    ativacaoWaba: z.object({ wabaId: z.uuid(), nomeExibicao: z.string() }).nullable(),
    estorno: z.object({ valorCentavos: z.number().int(), estornadoEm: dataIso }).nullable(),
    linhaDoTempo: z.array(
      z.object({
        tipo: z.enum(TIPOS_EVENTO_PEDIDO),
        ocorridoEm: dataIso,
        descricao: z.string(),
      }),
    ),
    criadoEm: dataIso,
    atualizadoEm: dataIso,
    finalizadoEm: dataIso.nullable(),
  })
  .meta({ id: 'PedidoDetalhe' });
export type PedidoDetalheResposta = z.infer<typeof pedidoDetalheEsquema>;

export const paginaPedidosEsquema = z
  .object({
    itens: z.array(pedidoResumoEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaPedidos' });
export type PaginaPedidosResposta = z.infer<typeof paginaPedidosEsquema>;
