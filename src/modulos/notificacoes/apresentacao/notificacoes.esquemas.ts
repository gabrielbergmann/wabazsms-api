import { z } from 'zod';

const dataIso = z.iso.datetime();

export const listarNotificacoesEsquema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(100).default(20),
  /** Booleano em texto na query (`true`/`false`). */
  apenasNaoLidas: z.stringbool().default(false),
});
export type ListarNotificacoesEntrada = z.infer<typeof listarNotificacoesEsquema>;

export const idNotificacaoEsquema = z.object({ id: z.uuid() });
export type IdNotificacaoEntrada = z.infer<typeof idNotificacaoEsquema>;

export const notificacaoEsquema = z
  .object({
    id: z.uuid(),
    tipo: z.string(),
    titulo: z.string(),
    mensagem: z.string(),
    link: z.string().nullable(),
    organizacaoId: z.uuid().nullable(),
    lida: z.boolean(),
    lidaEm: dataIso.nullable(),
    criadoEm: dataIso,
  })
  .meta({ id: 'Notificacao' });
export type NotificacaoResposta = z.infer<typeof notificacaoEsquema>;

export const paginaNotificacoesEsquema = z
  .object({
    itens: z.array(notificacaoEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
    totalNaoLidas: z.number().int(),
  })
  .meta({ id: 'PaginaNotificacoes' });
export type PaginaNotificacoesResposta = z.infer<typeof paginaNotificacoesEsquema>;
