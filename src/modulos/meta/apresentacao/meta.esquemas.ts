import { z } from 'zod';
import { ETAPAS_ATIVACAO_WABA, STATUS_ATIVACAO_WABA } from '../dominio/ativacao-waba.entidade';
import { SITUACOES_CONTA_META, STATUS_BM_META } from '../dominio/conta-meta';

// Entradas e contratos de resposta da integração com a Meta (spec 007). Textos da Meta (ex.:
// `GREEN`, `APPROVED`) vão como vieram; o app traduz. Token e PIN nunca saem (RF06, RF22),
// salvo o PIN na rota própria.

const dataIso = z.iso.datetime();

export const idRecursoEsquema = z.object({ id: z.uuid() });
export type IdRecursoEntrada = z.infer<typeof idRecursoEsquema>;

export const conectarBmsEsquema = z
  .strictObject({ codigo: z.string().min(1).max(4096), estado: z.string().min(1).max(128) })
  .meta({ id: 'ConectarBmsEntrada' });
export type ConectarBmsEntrada = z.infer<typeof conectarBmsEsquema>;

export const listarWabasEsquema = z.object({
  disponivelParaAtivacao: z
    .enum(['true', 'false'])
    .transform((texto) => texto === 'true')
    .optional(),
});
export type ListarWabasEntrada = z.infer<typeof listarWabasEsquema>;

export const listarAtivacoesEsquema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(100).default(20),
  pedidoId: z.uuid().optional(),
  status: z.enum(STATUS_ATIVACAO_WABA).optional(),
});
export type ListarAtivacoesEntrada = z.infer<typeof listarAtivacoesEsquema>;

/** `hub.mode`, `hub.verify_token` e `hub.challenge` da verificação do webhook (RF25). */
export const verificacaoWebhookEsquema = z.object({
  'hub.mode': z.string().optional(),
  'hub.verify_token': z.string().optional(),
  'hub.challenge': z.string().max(512).optional(),
});

export const configuracaoMetaEsquema = z
  .object({ habilitado: z.boolean() })
  .meta({ id: 'ConfiguracaoMeta' });
export type ConfiguracaoMetaResposta = z.infer<typeof configuracaoMetaEsquema>;

export const inicioConexaoMetaEsquema = z
  .object({ url: z.url() })
  .meta({ id: 'InicioConexaoMeta' });
export type InicioConexaoMetaResposta = z.infer<typeof inicioConexaoMetaEsquema>;

export const bmEsquema = z
  .object({
    id: z.uuid(),
    metaBmId: z.string(),
    nome: z.string().nullable(),
    status: z.enum(STATUS_BM_META),
    limiteMensagens: z.string().nullable(),
    maxNumeros: z.number().int().nullable(),
    motivoReautorizacao: z.string().nullable(),
    conectadaEm: dataIso,
    ultimaSincronizacaoEm: dataIso.nullable(),
    erroSincronizacao: z.string().nullable(),
  })
  .meta({ id: 'BmMeta' });
export type BmResposta = z.infer<typeof bmEsquema>;

const motivoSaudeEsquema = z.object({
  entidade: z.string(),
  codigo: z.number().int().nullable(),
  descricao: z.string(),
  solucao: z.string().nullable(),
});

export const wabaEsquema = z
  .object({
    id: z.uuid(),
    bmId: z.uuid(),
    metaWabaId: z.string(),
    nome: z.string().nullable(),
    saude: z.string().nullable(),
    motivosSaude: z.array(motivoSaudeEsquema),
    situacaoConta: z.enum(SITUACOES_CONTA_META),
    limiteMensagens: z.string().nullable(),
    ultimoAlertaTipo: z.string().nullable(),
    ultimoAlertaEm: dataIso.nullable(),
    sincronizadaEm: dataIso.nullable(),
    disponivelParaAtivacao: z.boolean(),
    motivoIndisponivel: z.string().nullable(),
  })
  .meta({ id: 'WabaMeta' });
export type WabaResposta = z.infer<typeof wabaEsquema>;

export const conexaoMetaEsquema = z
  .object({
    conexoes: z.array(
      z.object({
        bm: bmEsquema,
        wabas: z.array(wabaEsquema),
        reautorizada: z.boolean(),
        contasLidas: z.boolean(),
      }),
    ),
    contasIgnoradas: z.number().int(),
  })
  .meta({ id: 'ConexaoMeta' });
export type ConexaoMetaResposta = z.infer<typeof conexaoMetaEsquema>;

export const listaBmsEsquema = z.object({ itens: z.array(bmEsquema) }).meta({ id: 'ListaBmsMeta' });
export type ListaBmsResposta = z.infer<typeof listaBmsEsquema>;

export const bmDetalheEsquema = bmEsquema
  .extend({ wabas: z.array(wabaEsquema) })
  .meta({ id: 'BmMetaDetalhe' });
export type BmDetalheResposta = z.infer<typeof bmDetalheEsquema>;

export const sincronizacaoSolicitadaEsquema = z
  .object({ sincronizacaoSolicitadaEm: dataIso })
  .meta({ id: 'SincronizacaoBmSolicitada' });
export type SincronizacaoSolicitadaResposta = z.infer<typeof sincronizacaoSolicitadaEsquema>;

export const bmDesconectadaEsquema = z
  .object({ desconectadaEm: dataIso, aviso: z.string() })
  .meta({ id: 'BmMetaDesconectada' });
export type BmDesconectadaResposta = z.infer<typeof bmDesconectadaEsquema>;

export const listaWabasEsquema = z
  .object({ itens: z.array(wabaEsquema) })
  .meta({ id: 'ListaWabasMeta' });
export type ListaWabasResposta = z.infer<typeof listaWabasEsquema>;

export const numeroWabaEsquema = z
  .object({
    id: z.uuid(),
    metaNumeroId: z.string(),
    numeroExibicao: z.string(),
    nomeVerificado: z.string().nullable(),
    statusNome: z.string().nullable(),
    nomeSolicitado: z.string().nullable(),
    decisaoNome: z.string().nullable(),
    motivoRecusaNome: z.string().nullable(),
    statusVerificacao: z.string().nullable(),
    status: z.string().nullable(),
    qualidade: z.string().nullable(),
    plataforma: z.string().nullable(),
    vazao: z.string().nullable(),
    saude: z.string().nullable(),
    limiteMensagens: z.string().nullable(),
    sincronizadoEm: dataIso,
  })
  .meta({ id: 'NumeroWabaMeta' });

export const listaNumerosEsquema = z
  .object({ itens: z.array(numeroWabaEsquema) })
  .meta({ id: 'ListaNumerosWabaMeta' });
export type ListaNumerosResposta = z.infer<typeof listaNumerosEsquema>;

export const ativacaoEsquema = z
  .object({
    id: z.uuid(),
    pedidoId: z.uuid(),
    wabaId: z.uuid().nullable(),
    nomeExibicao: z.string(),
    numeroTelefone: z.string().nullable(),
    etapa: z.enum(ETAPAS_ATIVACAO_WABA),
    status: z.enum(STATUS_ATIVACAO_WABA),
    temPin: z.boolean(),
    erro: z.object({ codigo: z.string(), mensagem: z.string() }).nullable(),
    etapas: z.object({
      numeroAdicionadoEm: dataIso.nullable(),
      codigoSolicitadoEm: dataIso.nullable(),
      codigoRecebidoEm: dataIso.nullable(),
      codigoConfirmadoEm: dataIso.nullable(),
      registradoEm: dataIso.nullable(),
      falhouEm: dataIso.nullable(),
    }),
    criadoEm: dataIso,
    atualizadoEm: dataIso,
  })
  .meta({ id: 'AtivacaoWaba' });
export type AtivacaoResposta = z.infer<typeof ativacaoEsquema>;

export const paginaAtivacoesEsquema = z
  .object({
    itens: z.array(ativacaoEsquema),
    total: z.number().int(),
    pagina: z.number().int(),
    tamanho: z.number().int(),
  })
  .meta({ id: 'PaginaAtivacoesWaba' });
export type PaginaAtivacoesResposta = z.infer<typeof paginaAtivacoesEsquema>;

export const pinAtivacaoEsquema = z
  .object({ pin: z.string().regex(/^\d{6}$/), aviso: z.string() })
  .meta({ id: 'PinAtivacaoWaba' });
export type PinAtivacaoResposta = z.infer<typeof pinAtivacaoEsquema>;
