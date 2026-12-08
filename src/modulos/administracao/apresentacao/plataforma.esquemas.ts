import { z } from 'zod';
import {
  CODIGOS_PROVEDOR_PLATAFORMA,
  NIVEIS_PEDIDO_PLATAFORMA,
  PERFIS_PLATAFORMA,
  PRAZOS_LANDING_PLATAFORMA,
  STATUS_LANDING_PLATAFORMA,
  STATUS_ORGANIZACAO_PLATAFORMA,
  STATUS_PEDIDO_PLATAFORMA,
  STATUS_RECARGA_PLATAFORMA,
  STATUS_USUARIO_PLATAFORMA,
  TIPOS_LANCAMENTO_PLATAFORMA,
  TIPOS_REFERENCIA_PLATAFORMA,
} from '../aplicacao/contratos-plataforma';
import { MOTIVO_MAXIMO } from '../dominio/motivo';

// Entradas e contratos de resposta da plataforma (spec 010, Contratos). Valores em centavos,
// inteiros. Nenhuma resposta leva credencial de provedor, código recebido, texto do SMS, hash
// de senha ou segredo de 2FA; documentos saem mascarados (RNF04).

const dataIso = z.iso.datetime();
const centavos = z.number().int();
const dia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Use o formato AAAA-MM-DD.' })
  .optional();
const pagina = z.coerce.number().int().min(1).default(1);
const tamanho = z.coerce.number().int().min(1).max(100).default(20);
const nivel = z.enum(NIVEIS_PEDIDO_PLATAFORMA);
const statusPedido = z.enum(STATUS_PEDIDO_PLATAFORMA);
/** O tamanho (10 a 500) é conferido no caso de uso, com `PLATAFORMA_MOTIVO_OBRIGATORIO`. */
const motivo = z.string().max(MOTIVO_MAXIMO * 2);

function paginado<T extends z.ZodType>(item: T, id: string) {
  return z
    .object({
      itens: z.array(item),
      total: z.number().int(),
      pagina: z.number().int(),
      tamanho: z.number().int(),
    })
    .meta({ id });
}

// ------------------------------------------------------------------- parâmetros de caminho

export const idEsquema = z.object({ id: z.uuid() });
export type IdEntrada = z.infer<typeof idEsquema>;

/** `{id}` dos provedores é o identificador do catálogo (ex.: `SMS24H`), sem diferenciar caixa. */
export const idProvedorEsquema = z.object({ id: z.string().min(1).max(40) });
export type IdProvedorEntrada = z.infer<typeof idProvedorEsquema>;

export const nivelEsquema = z.object({ nivel });
export type NivelEntrada = z.infer<typeof nivelEsquema>;

export const prazoHorasEsquema = z.object({
  prazoHoras: z.coerce
    .number()
    .int()
    .refine((valor) => (PRAZOS_LANDING_PLATAFORMA as readonly number[]).includes(valor), {
      error: `Use um dos prazos: ${PRAZOS_LANDING_PLATAFORMA.join(', ')}.`,
    }),
});
export type PrazoHorasEntrada = z.infer<typeof prazoHorasEsquema>;

export const organizacaoIdEsquema = z.object({ organizacaoId: z.uuid() });
export type OrganizacaoIdEntrada = z.infer<typeof organizacaoIdEsquema>;

export const estornoCaminhoEsquema = z.object({ organizacaoId: z.uuid(), pedidoId: z.uuid() });
export type EstornoCaminhoEntrada = z.infer<typeof estornoCaminhoEsquema>;

// ------------------------------------------------------------------------- corpos comuns

export const motivoEsquema = z.strictObject({ motivo }).meta({ id: 'MotivoPlataformaEntrada' });
export type MotivoEntrada = z.infer<typeof motivoEsquema>;

// ----------------------------------------------------------------------------- painel

export const painelConsultaEsquema = z.object({
  de: dataIso.optional(),
  ate: dataIso.optional(),
});
export type PainelConsulta = z.infer<typeof painelConsultaEsquema>;

const cotacaoCampos = {
  valor: z.string().meta({ example: '5.432100' }),
  referenciaEm: z.string().meta({ example: '2026-12-03' }),
  origem: z.enum(['REGISTRADA', 'AMBIENTE']),
  desatualizada: z.boolean(),
};

export const painelRespostaEsquema = z
  .object({
    periodo: z.object({ de: dataIso, ate: dataIso }),
    financeiro: z.object({
      receitaPedidosCentavos: centavos,
      receitaLandingsCentavos: centavos,
      estornosCentavos: centavos,
      estornosPedidosCentavos: centavos,
      receitaLiquidaCentavos: centavos,
      custoProvedoresCentavos: centavos,
      margemCentavos: centavos,
      margemBps: z.number().int(),
      ajustesCreditoCentavos: centavos,
      ajustesDebitoCentavos: centavos,
    }),
    pedidos: z.object({
      total: z.number().int(),
      concluidos: z.number().int(),
      expirados: z.number().int(),
      cancelados: z.number().int(),
      emAndamento: z.number().int(),
    }),
    recargas: z.object({ quantidade: z.number().int(), valorCentavos: centavos }),
    provedores: z.array(
      z.object({
        id: z.uuid(),
        identificador: z.enum(CODIGOS_PROVEDOR_PLATAFORMA),
        nome: z.string(),
        ativo: z.boolean(),
        foraDoRoteamentoAte: dataIso.nullable(),
        tentativas: z.number().int(),
        sucessos: z.number().int(),
        taxaEntregaBps: z.number().int(),
        tempoMedioAteCodigoSegundos: z.number().int().nullable(),
        custoCentavos: centavos,
        saldoCentavos: centavos.nullable(),
        saldoAtualizadoEm: dataIso.nullable(),
      }),
    ),
    cotacaoDolar: z.object(cotacaoCampos),
  })
  .meta({ id: 'PainelPlataforma' });
export type PainelResposta = z.infer<typeof painelRespostaEsquema>;

// -------------------------------------------------------------------------- provedores

export const provedorRespostaEsquema = z
  .object({
    id: z.uuid().nullable(),
    identificador: z.enum(CODIGOS_PROVEDOR_PLATAFORMA),
    nome: z.string(),
    configurado: z.boolean(),
    ativo: z.boolean(),
    prioridade: z.number().int(),
    credenciaisConfiguradas: z.boolean(),
    saldo: z
      .object({
        valorCentavos: centavos,
        moeda: z.string(),
        valorBrlCentavos: centavos,
        lidoEm: dataIso,
      })
      .nullable(),
    foraDoRoteamentoAte: dataIso.nullable(),
    motivoRetirada: z.string().nullable(),
    taxaEntrega: z.object({
      percentual: z.number(),
      amostra: z.number().int(),
      origem: z.string(),
    }),
  })
  .meta({ id: 'ProvedorPlataforma' });
export type ProvedorResposta = z.infer<typeof provedorRespostaEsquema>;

export const listaProvedoresEsquema = z
  .object({ itens: z.array(provedorRespostaEsquema) })
  .meta({ id: 'ListaProvedoresPlataforma' });
export type ListaProvedoresResposta = z.infer<typeof listaProvedoresEsquema>;

export const atualizarProvedorEsquema = z
  .strictObject({
    ativo: z.boolean().optional(),
    prioridade: z.number().int().min(1).max(100).optional(),
  })
  .refine((corpo) => corpo.ativo !== undefined || corpo.prioridade !== undefined, {
    error: 'Informe ativo ou prioridade.',
  })
  .meta({ id: 'AtualizarProvedorEntrada' });
export type AtualizarProvedorEntrada = z.infer<typeof atualizarProvedorEsquema>;

export const credenciaisProvedorEsquema = z
  .strictObject({
    credenciais: z.strictObject({
      credencial: z.string().min(1).max(4096),
      segredoWebhook: z.string().min(1).max(4096).optional(),
    }),
  })
  .meta({ id: 'CredenciaisProvedorEntrada' });
export type CredenciaisProvedorEntrada = z.infer<typeof credenciaisProvedorEsquema>;

export const credenciaisGravadasEsquema = z
  .object({ credenciaisConfiguradas: z.literal(true), credenciaisAtualizadasEm: dataIso })
  .meta({ id: 'CredenciaisProvedorGravadas' });
export type CredenciaisGravadasResposta = z.infer<typeof credenciaisGravadasEsquema>;

export const saldoSolicitadoEsquema = z
  .object({ solicitadoEm: dataIso })
  .meta({ id: 'SaldoProvedorSolicitado' });
export type SaldoSolicitadoResposta = z.infer<typeof saldoSolicitadoEsquema>;

// ---------------------------------------------------------------------- preços e cotação

export const precoEntradaEsquema = z
  .strictObject({ precoCentavos: z.number().int() })
  .meta({ id: 'PrecoPlataformaEntrada' });
export type PrecoEntrada = z.infer<typeof precoEntradaEsquema>;

export const precoNivelRespostaEsquema = z
  .object({
    nivel,
    precoCentavos: centavos.nullable(),
    atualizadoEm: dataIso.nullable(),
    atualizadoPor: z.uuid().nullable(),
  })
  .meta({ id: 'PrecoNivelPlataforma' });
export type PrecoNivelResposta = z.infer<typeof precoNivelRespostaEsquema>;

export const listaPrecosNiveisEsquema = z
  .object({ itens: z.array(precoNivelRespostaEsquema) })
  .meta({ id: 'ListaPrecosNiveisPlataforma' });
export type ListaPrecosNiveisResposta = z.infer<typeof listaPrecosNiveisEsquema>;

export const precoLandingRespostaEsquema = z
  .object({
    prazoHoras: z.number().int(),
    precoCentavos: centavos,
    atualizadoEm: dataIso,
    atualizadoPor: z.uuid().nullable(),
  })
  .meta({ id: 'PrecoLandingPlataforma' });
export type PrecoLandingResposta = z.infer<typeof precoLandingRespostaEsquema>;

export const listaPrecosLandingEsquema = z
  .object({ itens: z.array(precoLandingRespostaEsquema) })
  .meta({ id: 'ListaPrecosLandingPlataforma' });
export type ListaPrecosLandingResposta = z.infer<typeof listaPrecosLandingEsquema>;

export const cotacaoEntradaEsquema = z
  .strictObject({
    valor: z.string().max(16).meta({ example: '5.4321' }),
    referenciaEm: z.string().max(10).meta({ example: '2026-12-03' }),
  })
  .meta({ id: 'CotacaoDolarEntrada' });
export type CotacaoEntrada = z.infer<typeof cotacaoEntradaEsquema>;

export const cotacaoRespostaEsquema = z
  .object(cotacaoCampos)
  .meta({ id: 'CotacaoDolarPlataforma' });
export type CotacaoResposta = z.infer<typeof cotacaoRespostaEsquema>;

// ------------------------------------------------------------------------ organizações

export const listarOrganizacoesEsquema = z.object({
  pagina,
  tamanho,
  busca: z.string().trim().min(1).max(120).optional(),
  status: z.enum(STATUS_ORGANIZACAO_PLATAFORMA).optional(),
});
export type ListarOrganizacoesEntrada = z.infer<typeof listarOrganizacoesEsquema>;

const documentoMascarado = z.object({
  tipo: z.enum(['CPF', 'CNPJ']),
  numero: z.string().meta({ example: '***.456.789-**' }),
});

export const organizacaoResumoEsquema = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    documento: documentoMascarado,
    emailContato: z.string(),
    telefone: z.string().nullable(),
    status: z.enum(STATUS_ORGANIZACAO_PLATAFORMA),
    bloqueadaEm: dataIso.nullable(),
    bloqueioMotivo: z.string().nullable(),
    criadoEm: dataIso,
  })
  .meta({ id: 'OrganizacaoPlataformaResumo' });
export type OrganizacaoResumoResposta = z.infer<typeof organizacaoResumoEsquema>;

export const paginaOrganizacoesEsquema = paginado(
  organizacaoResumoEsquema,
  'PaginaOrganizacoesPlataforma',
);
export type PaginaOrganizacoesResposta = z.infer<typeof paginaOrganizacoesEsquema>;

export const organizacaoDetalheEsquema = z
  .object({
    ...organizacaoResumoEsquema.shape,
    atualizadoEm: dataIso,
    membros: z.array(
      z.object({
        usuarioId: z.uuid(),
        nome: z.string(),
        email: z.string(),
        perfil: z.string(),
        status: z.string(),
        ultimoAcessoEm: dataIso.nullable(),
        criadoEm: dataIso,
      }),
    ),
    totalMembros: z.number().int(),
    saldo: z.object({ disponivelCentavos: centavos, reservadoCentavos: centavos }),
    contagens: z.object({
      pedidosEmAndamento: z.number().int(),
      bms: z.number().int().nullable(),
      landings: z.number().int(),
      chavesApiAtivas: z.number().int(),
    }),
  })
  .meta({ id: 'OrganizacaoPlataformaDetalhe' });
export type OrganizacaoDetalheResposta = z.infer<typeof organizacaoDetalheEsquema>;

// ---------------------------------------------------------------------------- carteira

export const listarLancamentosEsquema = z.object({
  pagina,
  tamanho,
  tipo: z.enum(TIPOS_LANCAMENTO_PLATAFORMA).optional(),
  de: dia,
  ate: dia,
});
export type ListarLancamentosEntrada = z.infer<typeof listarLancamentosEsquema>;

export const lancamentoRespostaEsquema = z
  .object({
    id: z.uuid(),
    tipo: z.enum(TIPOS_LANCAMENTO_PLATAFORMA),
    valorCentavos: centavos,
    efeitoDisponivelCentavos: centavos,
    efeitoReservadoCentavos: centavos,
    saldoDisponivelAposCentavos: centavos,
    saldoReservadoAposCentavos: centavos,
    referencia: z.object({ tipo: z.enum(TIPOS_REFERENCIA_PLATAFORMA), id: z.uuid() }),
    descricao: z.string(),
    motivo: z.string().nullable(),
    autor: z.object({ tipo: z.string(), id: z.string().nullable() }),
    criadoEm: dataIso,
  })
  .meta({ id: 'LancamentoPlataforma' });
export type LancamentoResposta = z.infer<typeof lancamentoRespostaEsquema>;

export const paginaLancamentosEsquema = paginado(
  lancamentoRespostaEsquema,
  'PaginaLancamentosPlataforma',
);
export type PaginaLancamentosResposta = z.infer<typeof paginaLancamentosEsquema>;

export const ajusteEntradaEsquema = z
  .strictObject({
    valorCentavos: z.number().int().meta({ description: 'Com sinal: positivo credita.' }),
    motivo,
  })
  .meta({ id: 'AjusteSaldoEntrada' });
export type AjusteEntrada = z.infer<typeof ajusteEntradaEsquema>;

export const ajusteRespostaEsquema = z
  .object({
    lancamentoId: z.uuid(),
    saldoDisponivelCentavos: centavos,
    saldoReservadoCentavos: centavos,
  })
  .meta({ id: 'AjusteSaldoRealizado' });
export type AjusteResposta = z.infer<typeof ajusteRespostaEsquema>;

// ---------------------------------------------------------------------------- usuários

export const listarUsuariosEsquema = z.object({
  pagina,
  tamanho,
  busca: z.string().trim().min(1).max(120).optional(),
  status: z.enum(STATUS_USUARIO_PLATAFORMA).optional(),
  perfilPlataforma: z.enum(PERFIS_PLATAFORMA).optional(),
});
export type ListarUsuariosEntrada = z.infer<typeof listarUsuariosEsquema>;

export const usuarioResumoEsquema = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    email: z.string(),
    documento: documentoMascarado.nullable(),
    emailConfirmado: z.boolean(),
    doisFatoresAtivo: z.boolean(),
    status: z.enum(STATUS_USUARIO_PLATAFORMA),
    perfilPlataforma: z.enum(PERFIS_PLATAFORMA).nullable(),
    ultimoLoginEm: dataIso.nullable(),
    bloqueadoEm: dataIso.nullable(),
    bloqueioMotivo: z.string().nullable(),
    criadoEm: dataIso,
  })
  .meta({ id: 'UsuarioPlataformaResumo' });
export type UsuarioResumoResposta = z.infer<typeof usuarioResumoEsquema>;

export const paginaUsuariosEsquema = paginado(usuarioResumoEsquema, 'PaginaUsuariosPlataforma');
export type PaginaUsuariosResposta = z.infer<typeof paginaUsuariosEsquema>;

export const usuarioDetalheEsquema = z
  .object({
    ...usuarioResumoEsquema.shape,
    organizacoes: z.array(
      z.object({
        organizacaoId: z.uuid(),
        nome: z.string(),
        perfil: z.string(),
        status: z.enum(STATUS_ORGANIZACAO_PLATAFORMA),
      }),
    ),
  })
  .meta({ id: 'UsuarioPlataformaDetalhe' });
export type UsuarioDetalheResposta = z.infer<typeof usuarioDetalheEsquema>;

// ----------------------------------------------------------------------------- pedidos

export const listarPedidosEsquema = z.object({
  pagina,
  tamanho,
  organizacaoId: z.uuid().optional(),
  status: statusPedido.optional(),
  nivel: nivel.optional(),
  de: dia,
  ate: dia,
});
export type ListarPedidosEntrada = z.infer<typeof listarPedidosEsquema>;

const provedorFinal = z
  .object({ id: z.uuid(), identificador: z.enum(CODIGOS_PROVEDOR_PLATAFORMA), nome: z.string() })
  .nullable();

export const pedidoResumoEsquema = z
  .object({
    id: z.uuid(),
    organizacao: z.object({ id: z.uuid(), nome: z.string() }),
    nivel,
    status: statusPedido,
    precoCentavos: centavos,
    valorCapturadoCentavos: centavos,
    estornadoCentavos: centavos,
    custoCentavos: centavos,
    margemCentavos: centavos,
    provedorFinal,
    tentativas: z.number().int(),
    criadoEm: dataIso,
    finalizadoEm: dataIso.nullable(),
  })
  .meta({ id: 'PedidoPlataformaResumo' });
export type PedidoResumoResposta = z.infer<typeof pedidoResumoEsquema>;

export const paginaPedidosEsquema = paginado(pedidoResumoEsquema, 'PaginaPedidosPlataforma');
export type PaginaPedidosResposta = z.infer<typeof paginaPedidosEsquema>;

export const pedidoDetalheEsquema = z
  .object({
    ...pedidoResumoEsquema.shape,
    criadoPor: z.object({ usuarioId: z.uuid(), nome: z.string() }),
    origem: z.string(),
    motivoCancelamento: z.string().nullable(),
    numeroTelefone: z.string().nullable(),
    tentativaAtual: z.number().int(),
    tentativasMaximas: z.number().int(),
    janelaExpiraEm: dataIso,
    codigoRecebidoEm: dataIso.nullable(),
    estornadoEm: dataIso.nullable(),
    atualizadoEm: dataIso,
    linhaDoTempo: z.array(
      z.object({ tipo: z.string(), ocorridoEm: dataIso, descricao: z.string() }),
    ),
    historicoTentativas: z.array(
      z.object({
        id: z.uuid(),
        ordem: z.number().int(),
        provedor: z.string(),
        status: z.string(),
        motivoEncerramento: z.string().nullable(),
        motivoFalha: z.string().nullable(),
        numeroTelefone: z.string().nullable(),
        operadora: z.string().nullable(),
        custoCentavos: centavos.nullable(),
        custoMoeda: z.string().nullable(),
        cotacao: z.string().nullable(),
        custoBrlCentavos: centavos.nullable(),
        custoAdicionalBrlCentavos: centavos,
        recebeuCodigo: z
          .boolean()
          .meta({ description: 'Se chegou código; o código não sai (RNF04).' }),
        codigoRecebidoEm: dataIso.nullable(),
        criadoEm: dataIso,
        finalizadaEm: dataIso.nullable(),
      }),
    ),
    lancamentos: z.array(lancamentoRespostaEsquema),
    ativacaoWaba: z
      .object({
        id: z.uuid(),
        etapa: z.string(),
        status: z.string(),
        nomeExibicao: z.string(),
        numeroTelefone: z.string().nullable(),
        erro: z.object({ codigo: z.string(), mensagem: z.string() }).nullable(),
        criadoEm: dataIso,
        atualizadoEm: dataIso,
      })
      .nullable(),
  })
  .meta({ id: 'PedidoPlataformaDetalhe' });
export type PedidoDetalheResposta = z.infer<typeof pedidoDetalheEsquema>;

export const estornoEntradaEsquema = z
  .strictObject({ valorCentavos: z.number().int(), motivo })
  .meta({ id: 'EstornoManualEntrada' });
export type EstornoEntrada = z.infer<typeof estornoEntradaEsquema>;

export const estornoRespostaEsquema = z
  .object({
    lancamentoId: z.uuid(),
    valorEstornadoTotalCentavos: centavos,
    saldoDisponivelCentavos: centavos,
  })
  .meta({ id: 'EstornoManualRealizado' });
export type EstornoResposta = z.infer<typeof estornoRespostaEsquema>;

// ----------------------------------------------------------------------------- recargas

export const listarRecargasEsquema = z.object({
  pagina,
  tamanho,
  organizacaoId: z.uuid().optional(),
  status: z.enum(STATUS_RECARGA_PLATAFORMA).optional(),
  de: dia,
  ate: dia,
});
export type ListarRecargasEntrada = z.infer<typeof listarRecargasEsquema>;

export const recargaRespostaEsquema = z
  .object({
    id: z.uuid(),
    organizacaoId: z.uuid(),
    usuarioId: z.uuid(),
    valorCentavos: centavos,
    status: z.enum(STATUS_RECARGA_PLATAFORMA),
    adaptador: z.string(),
    expiraEm: dataIso.nullable(),
    confirmadaEm: dataIso.nullable(),
    valorPagoCentavos: centavos.nullable(),
    criadoEm: dataIso,
  })
  .meta({ id: 'RecargaPlataforma' });
export type RecargaResposta = z.infer<typeof recargaRespostaEsquema>;

export const paginaRecargasEsquema = paginado(recargaRespostaEsquema, 'PaginaRecargasPlataforma');
export type PaginaRecargasResposta = z.infer<typeof paginaRecargasEsquema>;

// ----------------------------------------------------------------------------- landings

export const listarLandingsEsquema = z.object({
  pagina,
  tamanho,
  organizacaoId: z.uuid().optional(),
  status: z.enum(STATUS_LANDING_PLATAFORMA).optional(),
  slug: z.string().trim().min(1).max(63).optional(),
});
export type ListarLandingsEntrada = z.infer<typeof listarLandingsEsquema>;

export const landingResumoEsquema = z
  .object({
    id: z.uuid(),
    organizacaoId: z.uuid(),
    nome: z.string(),
    slug: z.string().nullable(),
    status: z.enum(STATUS_LANDING_PLATAFORMA),
    url: z.string().nullable(),
    publicadaPrimeiraVezEm: dataIso.nullable(),
    venceEm: dataIso.nullable(),
    retiradaEm: dataIso.nullable(),
    retiradaMotivo: z.string().nullable(),
    criadoPorUsuarioId: z.uuid(),
    criadoEm: dataIso,
    atualizadoEm: dataIso,
  })
  .meta({ id: 'LandingPlataformaResumo' });
export type LandingResumoResposta = z.infer<typeof landingResumoEsquema>;

export const paginaLandingsEsquema = paginado(landingResumoEsquema, 'PaginaLandingsPlataforma');
export type PaginaLandingsResposta = z.infer<typeof paginaLandingsEsquema>;

export const landingDetalheEsquema = z
  .object({
    ...landingResumoEsquema.shape,
    conteudo: z.record(z.string(), z.unknown()),
    publicacoes: z.array(
      z.object({
        id: z.uuid(),
        tipo: z.string(),
        prazoHoras: z.number().int(),
        precoCentavos: centavos,
        venceEmAntes: dataIso.nullable(),
        venceEmDepois: dataIso,
        criadoPorUsuarioId: z.uuid(),
        criadoEm: dataIso,
      }),
    ),
  })
  .meta({ id: 'LandingPlataformaDetalhe' });
export type LandingDetalheResposta = z.infer<typeof landingDetalheEsquema>;

// ---------------------------------------------------------------------------- auditoria

export const listarAuditoriaEsquema = z.object({
  pagina,
  tamanho,
  acao: z.string().trim().min(1).max(100).optional(),
  organizacaoId: z.uuid().optional(),
  atorId: z.uuid().optional(),
  recursoTipo: z.string().trim().min(1).max(60).optional(),
  recursoId: z.string().trim().min(1).max(100).optional(),
  de: dia,
  ate: dia,
});
export type ListarAuditoriaEntrada = z.infer<typeof listarAuditoriaEsquema>;

export const registroAuditoriaEsquema = z
  .object({
    id: z.uuid(),
    ocorridoEm: dataIso,
    acao: z.string(),
    atorTipo: z.string(),
    atorId: z.string().nullable(),
    organizacaoId: z.uuid().nullable(),
    recursoTipo: z.string(),
    recursoId: z.string().nullable(),
    ip: z.string().nullable(),
    rastreio: z.string().nullable(),
    dados: z.record(z.string(), z.unknown()),
  })
  .meta({ id: 'RegistroAuditoriaPlataforma' });
export type RegistroAuditoriaResposta = z.infer<typeof registroAuditoriaEsquema>;

export const paginaAuditoriaEsquema = paginado(
  registroAuditoriaEsquema,
  'PaginaAuditoriaPlataforma',
);
export type PaginaAuditoriaResposta = z.infer<typeof paginaAuditoriaEsquema>;
