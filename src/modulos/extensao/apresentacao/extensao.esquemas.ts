import { z } from 'zod';
import { STATUS_PEDIDO_EXTENSAO } from '../aplicacao/portas/pedidos-extensao.porta';

const extensaoId = z.string().regex(/^[a-p]{32}$/, 'Extensão inválida.');

export const autorizarExtensaoEsquema = z
  .object({
    extensaoId,
    desafio: z.string().regex(/^[\w-]{43}$/, 'Desafio inválido.'),
    estado: z.string().regex(/^[\w-]{22,128}$/, 'Estado inválido.'),
  })
  .strict()
  .meta({ id: 'AutorizarExtensao' });
export type AutorizarExtensaoCorpo = z.infer<typeof autorizarExtensaoEsquema>;

export const autorizacaoExtensaoEsquema = z
  .object({ enderecoRetorno: z.url(), expiraEm: z.iso.datetime() })
  .meta({ id: 'AutorizacaoExtensao' });
export type AutorizacaoExtensaoResposta = z.infer<typeof autorizacaoExtensaoEsquema>;

export const conectarExtensaoEsquema = z
  .object({
    extensaoId,
    codigo: z.string().regex(/^[\w-]{43}$/, 'Código inválido.'),
    /** RFC 7636, seção 4.1: 43 a 128 caracteres não reservados. */
    verificador: z.string().regex(/^[\w.~-]{43,128}$/, 'Verificador inválido.'),
  })
  .strict()
  .meta({ id: 'ConectarExtensao' });
export type ConectarExtensaoCorpo = z.infer<typeof conectarExtensaoEsquema>;

export const extensaoConectadaEsquema = z
  .object({
    token: z.string(),
    expiraEm: z.iso.datetime(),
    usuario: z.object({ nome: z.string() }),
    organizacao: z.object({ nome: z.string() }),
  })
  .meta({ id: 'ExtensaoConectada' });
export type ExtensaoConectadaResposta = z.infer<typeof extensaoConectadaEsquema>;

export const listaPedidosExtensaoEsquema = z
  .object({
    itens: z.array(
      z
        .object({
          id: z.uuid(),
          numeroTelefone: z.string().nullable(),
          status: z.enum(STATUS_PEDIDO_EXTENSAO),
          codigoRecebido: z.string().nullable(),
          codigoRecebidoEm: z.iso.datetime().nullable(),
          janelaExpiraEm: z.iso.datetime(),
        })
        .strict(),
    ),
  })
  .strict()
  .meta({ id: 'ListaPedidosExtensao' });
export type ListaPedidosExtensaoResposta = z.infer<typeof listaPedidosExtensaoEsquema>;
