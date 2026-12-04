import { z } from 'zod';
import { STATUS_RECARGA } from '../dominio/recarga.entidade';

// Entradas e contratos de resposta da recarga Pix (spec 004). Valores em centavos, inteiros.
// O limite de valor fica no domínio, com o código CARTEIRA_RECARGA_FORA_DO_LIMITE (RF19).

const statusRecarga = z.enum(STATUS_RECARGA);
const dataIso = z.iso.datetime();

export const idRecargaEsquema = z.object({ id: z.uuid() });
export type IdRecargaEntrada = z.infer<typeof idRecargaEsquema>;

export const criarRecargaEsquema = z
  .strictObject({ valorCentavos: z.int() })
  .meta({ id: 'CriarRecargaEntrada' });
export type CriarRecargaEntrada = z.infer<typeof criarRecargaEsquema>;

export const simularPagamentoEsquema = z
  .strictObject({ valorPagoCentavos: z.int().positive().optional() })
  .meta({ id: 'SimularPagamentoEntrada' })
  .optional();
export type SimularPagamentoEntrada = z.infer<typeof simularPagamentoEsquema>;

export const listarRecargasEsquema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(100).default(20),
  status: statusRecarga.optional(),
});
export type ListarRecargasEntrada = z.infer<typeof listarRecargasEsquema>;

export const recargaEsquema = z
  .object({
    id: z.uuid(),
    status: statusRecarga,
    valorCentavos: z.number().int(),
    pix: z
      .object({
        copiaECola: z.string(),
        qrCodeBase64: z.string().nullable(),
        linkPagamento: z.string().nullable(),
      })
      .nullable(),
    expiraEm: dataIso.nullable(),
    confirmadaEm: dataIso.nullable(),
    criadoEm: dataIso,
    simulavel: z.boolean(),
  })
  .meta({ id: 'Recarga' });
export type RecargaResposta = z.infer<typeof recargaEsquema>;

export const paginaRecargasEsquema = z
  .object({
    itens: z.array(recargaEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaRecargas' });
export type PaginaRecargasResposta = z.infer<typeof paginaRecargasEsquema>;

/** Query do webhook: `data.id` (id da order) e `type`; o corpo é ignorado (fluxo 3). */
export const consultaWebhookEsquema = z.object({
  'data.id': z.string().max(200).optional(),
  type: z.string().max(50).optional(),
});
