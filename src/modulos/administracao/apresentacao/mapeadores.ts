import type { AtorPlataforma } from '../aplicacao/ator-plataforma';
import type { OrganizacaoPlataformaDetalhe } from '../aplicacao/casos-de-uso/obter-organizacao-plataforma.caso-de-uso';
import type { PainelIndicadores } from '../aplicacao/casos-de-uso/obter-painel-indicadores.caso-de-uso';
import type { PedidoPlataformaCompleto } from '../aplicacao/casos-de-uso/obter-pedido-plataforma.caso-de-uso';
import type { UsuarioPlataformaDetalhe } from '../aplicacao/casos-de-uso/obter-usuario-plataforma.caso-de-uso';
import type { PedidoPlataformaResumo } from '../aplicacao/casos-de-uso/listar-pedidos-plataforma.caso-de-uso';
import {
  CODIGOS_PROVEDOR_PLATAFORMA,
  type CodigoProvedorPlataforma,
  type Pagina,
  PRAZOS_LANDING_PLATAFORMA,
  type PrazoLandingPlataforma,
} from '../aplicacao/contratos-plataforma';
import type {
  AjusteRealizado,
  LancamentoPlataforma,
} from '../aplicacao/portas/carteira-plataforma.porta';
import type {
  LandingPlataforma,
  LandingPlataformaDetalhe,
  PrecoLandingPlataforma,
} from '../aplicacao/portas/landings-plataforma.porta';
import type { OrganizacaoPlataforma } from '../aplicacao/portas/organizacoes-plataforma.porta';
import type {
  EstornoRealizado,
  PrecoNivelPlataforma,
} from '../aplicacao/portas/pedidos-plataforma.porta';
import type {
  CotacaoPlataforma,
  ProvedorPlataforma,
} from '../aplicacao/portas/provedores-plataforma.porta';
import type { RecargaPlataforma } from '../aplicacao/portas/recargas-plataforma.porta';
import type { RegistroAuditoriaPlataforma } from '../aplicacao/portas/auditoria-plataforma.porta';
import type { UsuarioPlataforma } from '../aplicacao/portas/usuarios-plataforma.porta';
import { mascararDocumento } from '../dominio/documento-mascarado';
import type { UsuarioAutenticado } from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import type {
  AjusteResposta,
  CotacaoResposta,
  EstornoResposta,
  LancamentoResposta,
  LandingDetalheResposta,
  LandingResumoResposta,
  OrganizacaoDetalheResposta,
  OrganizacaoResumoResposta,
  PainelResposta,
  PedidoDetalheResposta,
  PedidoResumoResposta,
  PrecoLandingResposta,
  PrecoNivelResposta,
  ProvedorResposta,
  RecargaResposta,
  RegistroAuditoriaResposta,
  UsuarioDetalheResposta,
  UsuarioResumoResposta,
} from './plataforma.esquemas';

const iso = (data: Date | null): string | null => data?.toISOString() ?? null;

/** Autor, IP e rastreio de quem age na plataforma (auditoria, RF05). */
export function atorDaRequisicao(usuario: UsuarioAutenticado): AtorPlataforma {
  return { usuarioId: usuario.usuarioId, ip: usuario.ip, rastreio: usuario.requestId };
}

export function paraPagina<T, R>(pagina: Pagina<T>, mapear: (item: T) => R): Pagina<R> {
  return { ...pagina, itens: pagina.itens.map(mapear) };
}

/** Identificador do catálogo da 005 (o tipo da porta é texto). */
function identificador(codigo: string): CodigoProvedorPlataforma {
  const conhecido = CODIGOS_PROVEDOR_PLATAFORMA.find((valor) => valor === codigo);
  if (conhecido === undefined) throw new Error(`Provedor fora do catálogo: ${codigo}`);
  return conhecido;
}

export function ehPrazoLanding(valor: number): valor is PrazoLandingPlataforma {
  return (PRAZOS_LANDING_PLATAFORMA as readonly number[]).includes(valor);
}

export function paraPainel(painel: PainelIndicadores): PainelResposta {
  const f = painel.financeiro;
  return {
    periodo: { de: painel.periodo.inicio.toISOString(), ate: painel.periodo.fim.toISOString() },
    financeiro: {
      receitaPedidosCentavos: f.receitaPedidos.centavosComoNumero(),
      receitaLandingsCentavos: f.receitaLandings.centavosComoNumero(),
      estornosCentavos: f.estornos.centavosComoNumero(),
      estornosPedidosCentavos: f.estornosPedidos.centavosComoNumero(),
      receitaLiquidaCentavos: f.receitaLiquida.centavosComoNumero(),
      custoProvedoresCentavos: f.custoProvedores.centavosComoNumero(),
      margemCentavos: f.margem.centavosComoNumero(),
      margemBps: f.margemBps,
      ajustesCreditoCentavos: f.ajustesCredito.centavosComoNumero(),
      ajustesDebitoCentavos: f.ajustesDebito.centavosComoNumero(),
    },
    pedidos: painel.pedidos,
    recargas: {
      quantidade: painel.recargas.quantidade,
      valorCentavos: painel.recargas.valor.centavosComoNumero(),
    },
    provedores: painel.provedores.map((provedor) => ({
      id: provedor.id,
      identificador: identificador(provedor.codigo),
      nome: provedor.nome,
      ativo: provedor.ativo,
      foraDoRoteamentoAte: iso(provedor.foraDoRoteamentoAte),
      tentativas: provedor.tentativas,
      sucessos: provedor.sucessos,
      taxaEntregaBps: provedor.taxaEntregaBps,
      tempoMedioAteCodigoSegundos: provedor.tempoMedioAteCodigoSegundos,
      custoCentavos: provedor.custo.centavosComoNumero(),
      saldoCentavos: provedor.saldo?.valorBrlCentavos ?? null,
      saldoAtualizadoEm: iso(provedor.saldo?.lidoEm ?? null),
    })),
    cotacaoDolar: paraCotacao(painel.cotacaoDolar),
  };
}

export function paraProvedor(provedor: ProvedorPlataforma): ProvedorResposta {
  return {
    id: provedor.id,
    identificador: identificador(provedor.codigo),
    nome: provedor.nome,
    configurado: provedor.configurado,
    ativo: provedor.ativo,
    prioridade: provedor.prioridade,
    credenciaisConfiguradas: provedor.credenciaisConfiguradas,
    saldo:
      provedor.saldo === null
        ? null
        : {
            valorCentavos: provedor.saldo.valorCentavos,
            moeda: provedor.saldo.moeda,
            valorBrlCentavos: provedor.saldo.valorBrlCentavos,
            lidoEm: provedor.saldo.lidoEm.toISOString(),
          },
    foraDoRoteamentoAte: iso(provedor.foraDoRoteamentoAte),
    motivoRetirada: provedor.motivoRetirada,
    taxaEntrega: { ...provedor.taxaEntrega },
  };
}

export function paraCotacao(cotacao: CotacaoPlataforma): CotacaoResposta {
  return {
    valor: cotacao.valor,
    referenciaEm: cotacao.referenciaEm,
    origem: cotacao.origem === 'AMBIENTE' ? 'AMBIENTE' : 'REGISTRADA',
    desatualizada: cotacao.desatualizada,
  };
}

export function paraPrecoNivel(preco: PrecoNivelPlataforma): PrecoNivelResposta {
  return {
    nivel: preco.nivel,
    precoCentavos: preco.preco?.centavosComoNumero() ?? null,
    atualizadoEm: iso(preco.atualizadoEm),
    atualizadoPor: preco.atualizadoPorUsuarioId,
  };
}

export function paraPrecoLanding(preco: PrecoLandingPlataforma): PrecoLandingResposta {
  return {
    prazoHoras: preco.prazoHoras,
    precoCentavos: preco.preco.centavosComoNumero(),
    atualizadoEm: preco.atualizadoEm.toISOString(),
    atualizadoPor: preco.atualizadoPorUsuarioId,
  };
}

export function paraOrganizacaoResumo(
  organizacao: OrganizacaoPlataforma,
): OrganizacaoResumoResposta {
  return {
    id: organizacao.id,
    nome: organizacao.nome,
    documento: {
      tipo: organizacao.documentoTipo,
      numero: mascararDocumento(organizacao.documentoTipo, organizacao.documentoNumero),
    },
    emailContato: organizacao.emailContato,
    telefone: organizacao.telefone,
    status: organizacao.status,
    bloqueadaEm: iso(organizacao.bloqueadaEm),
    bloqueioMotivo: organizacao.bloqueioMotivo,
    criadoEm: organizacao.criadoEm.toISOString(),
  };
}

export function paraOrganizacaoDetalhe(
  detalhe: OrganizacaoPlataformaDetalhe,
): OrganizacaoDetalheResposta {
  return {
    ...paraOrganizacaoResumo(detalhe.organizacao),
    atualizadoEm: detalhe.organizacao.atualizadoEm.toISOString(),
    membros: detalhe.membros.map((membro) => ({
      usuarioId: membro.usuarioId,
      nome: membro.nome,
      email: membro.email,
      perfil: membro.perfil,
      status: membro.status,
      ultimoAcessoEm: iso(membro.ultimoAcessoEm),
      criadoEm: membro.criadoEm.toISOString(),
    })),
    totalMembros: detalhe.totalMembros,
    saldo: {
      disponivelCentavos: detalhe.saldo.disponivel.centavosComoNumero(),
      reservadoCentavos: detalhe.saldo.reservado.centavosComoNumero(),
    },
    contagens: { ...detalhe.contagens },
  };
}

export function paraLancamento(lancamento: LancamentoPlataforma): LancamentoResposta {
  return {
    id: lancamento.id,
    tipo: lancamento.tipo,
    valorCentavos: lancamento.valor.centavosComoNumero(),
    efeitoDisponivelCentavos: lancamento.efeitoDisponivel.centavosComoNumero(),
    efeitoReservadoCentavos: lancamento.efeitoReservado.centavosComoNumero(),
    saldoDisponivelAposCentavos: lancamento.saldoDisponivelApos.centavosComoNumero(),
    saldoReservadoAposCentavos: lancamento.saldoReservadoApos.centavosComoNumero(),
    referencia: { ...lancamento.referencia },
    descricao: lancamento.descricao,
    motivo: lancamento.motivo,
    autor: { ...lancamento.autor },
    criadoEm: lancamento.criadoEm.toISOString(),
  };
}

export function paraAjuste(ajuste: AjusteRealizado): AjusteResposta {
  return {
    lancamentoId: ajuste.lancamentoId,
    saldoDisponivelCentavos: ajuste.saldoDisponivel.centavosComoNumero(),
    saldoReservadoCentavos: ajuste.saldoReservado.centavosComoNumero(),
  };
}

export function paraUsuarioResumo(usuario: UsuarioPlataforma): UsuarioResumoResposta {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    documento:
      usuario.documento === null
        ? null
        : {
            tipo: usuario.documento.tipo,
            numero: mascararDocumento(usuario.documento.tipo, usuario.documento.numero),
          },
    emailConfirmado: usuario.emailConfirmado,
    doisFatoresAtivo: usuario.doisFatoresAtivo,
    status: usuario.status,
    perfilPlataforma: usuario.perfilPlataforma,
    ultimoLoginEm: iso(usuario.ultimoLoginEm),
    bloqueadoEm: iso(usuario.bloqueadoEm),
    bloqueioMotivo: usuario.bloqueioMotivo,
    criadoEm: usuario.criadoEm.toISOString(),
  };
}

export function paraUsuarioDetalhe(detalhe: UsuarioPlataformaDetalhe): UsuarioDetalheResposta {
  return {
    ...paraUsuarioResumo(detalhe.usuario),
    organizacoes: detalhe.organizacoes.map((vinculo) => ({ ...vinculo })),
  };
}

export function paraPedidoResumo(resumo: PedidoPlataformaResumo): PedidoResumoResposta {
  const pedido = resumo.pedido;
  return {
    id: pedido.id,
    organizacao: { ...resumo.organizacao },
    nivel: pedido.nivel,
    status: pedido.status,
    precoCentavos: pedido.preco.centavosComoNumero(),
    valorCapturadoCentavos: pedido.capturado.centavosComoNumero(),
    estornadoCentavos: pedido.estornado.centavosComoNumero(),
    custoCentavos: resumo.custo.centavosComoNumero(),
    margemCentavos: resumo.margem.centavosComoNumero(),
    provedorFinal:
      resumo.provedorFinal === null
        ? null
        : {
            id: resumo.provedorFinal.id,
            identificador: identificador(resumo.provedorFinal.codigo),
            nome: resumo.provedorFinal.nome,
          },
    tentativas: resumo.tentativas,
    criadoEm: pedido.criadoEm.toISOString(),
    finalizadoEm: iso(pedido.finalizadoEm),
  };
}

export function paraPedidoDetalhe(completo: PedidoPlataformaCompleto): PedidoDetalheResposta {
  const pedido = completo.pedido;
  return {
    ...paraPedidoResumo({
      pedido,
      organizacao: completo.organizacao,
      custo: completo.custo,
      margem: completo.margem,
      tentativas: completo.tentativas.length,
      provedorFinal: completo.provedorFinal,
    }),
    criadoPor: { ...pedido.criadoPor },
    origem: pedido.origem,
    motivoCancelamento: pedido.motivoCancelamento,
    numeroTelefone: pedido.numeroTelefone,
    tentativaAtual: pedido.tentativaAtual,
    tentativasMaximas: pedido.tentativasMaximas,
    janelaExpiraEm: pedido.janelaExpiraEm.toISOString(),
    codigoRecebidoEm: iso(pedido.codigoRecebidoEm),
    estornadoEm: iso(pedido.estornadoEm),
    atualizadoEm: pedido.atualizadoEm.toISOString(),
    linhaDoTempo: pedido.linhaDoTempo.map((etapa) => ({
      tipo: etapa.tipo,
      ocorridoEm: etapa.ocorridoEm.toISOString(),
      descricao: etapa.descricao,
    })),
    historicoTentativas: completo.tentativas.map((tentativa) => ({
      id: tentativa.id,
      ordem: tentativa.ordem,
      provedor: tentativa.provedor,
      status: tentativa.status,
      motivoEncerramento: tentativa.motivoEncerramento,
      motivoFalha: tentativa.motivoFalha,
      numeroTelefone: tentativa.numeroTelefone,
      operadora: tentativa.operadora,
      custoCentavos: tentativa.custoCentavos,
      custoMoeda: tentativa.custoMoeda,
      cotacao: tentativa.cotacao,
      custoBrlCentavos: tentativa.custoBrlCentavos,
      custoAdicionalBrlCentavos: tentativa.custoAdicionalBrlCentavos,
      recebeuCodigo: tentativa.codigoRecebido,
      codigoRecebidoEm: iso(tentativa.codigoRecebidoEm),
      criadoEm: tentativa.criadoEm.toISOString(),
      finalizadaEm: iso(tentativa.finalizadaEm),
    })),
    lancamentos: completo.lancamentos.map(paraLancamento),
    ativacaoWaba:
      completo.ativacaoWaba === null
        ? null
        : {
            ...completo.ativacaoWaba,
            criadoEm: completo.ativacaoWaba.criadoEm.toISOString(),
            atualizadoEm: completo.ativacaoWaba.atualizadoEm.toISOString(),
          },
  };
}

export function paraEstorno(estorno: EstornoRealizado): EstornoResposta {
  return {
    lancamentoId: estorno.lancamentoId,
    valorEstornadoTotalCentavos: estorno.estornadoTotal.centavosComoNumero(),
    saldoDisponivelCentavos: estorno.saldoDisponivel.centavosComoNumero(),
  };
}

export function paraRecarga(recarga: RecargaPlataforma): RecargaResposta {
  return {
    id: recarga.id,
    organizacaoId: recarga.organizacaoId,
    usuarioId: recarga.usuarioId,
    valorCentavos: recarga.valor.centavosComoNumero(),
    status: recarga.status,
    adaptador: recarga.adaptador,
    expiraEm: iso(recarga.expiraEm),
    confirmadaEm: iso(recarga.confirmadaEm),
    valorPagoCentavos: recarga.valorPago?.centavosComoNumero() ?? null,
    criadoEm: recarga.criadoEm.toISOString(),
  };
}

export function paraLandingResumo(landing: LandingPlataforma): LandingResumoResposta {
  return {
    id: landing.id,
    organizacaoId: landing.organizacaoId,
    nome: landing.nome,
    slug: landing.slug,
    status: landing.status,
    url: landing.url,
    publicadaPrimeiraVezEm: iso(landing.publicadaPrimeiraVezEm),
    venceEm: iso(landing.venceEm),
    retiradaEm: iso(landing.retiradaEm),
    retiradaMotivo: landing.retiradaMotivo,
    criadoPorUsuarioId: landing.criadoPorUsuarioId,
    criadoEm: landing.criadoEm.toISOString(),
    atualizadoEm: landing.atualizadoEm.toISOString(),
  };
}

export function paraLandingDetalhe(detalhe: LandingPlataformaDetalhe): LandingDetalheResposta {
  return {
    ...paraLandingResumo(detalhe.landing),
    conteudo: detalhe.landing.conteudo,
    publicacoes: detalhe.publicacoes.map((publicacao) => ({
      id: publicacao.id,
      tipo: publicacao.tipo,
      prazoHoras: publicacao.prazoHoras,
      precoCentavos: publicacao.preco.centavosComoNumero(),
      venceEmAntes: iso(publicacao.venceEmAntes),
      venceEmDepois: publicacao.venceEmDepois.toISOString(),
      criadoPorUsuarioId: publicacao.criadoPorUsuarioId,
      criadoEm: publicacao.criadoEm.toISOString(),
    })),
  };
}

export function paraRegistroAuditoria(
  registro: RegistroAuditoriaPlataforma,
): RegistroAuditoriaResposta {
  return {
    id: registro.id,
    ocorridoEm: registro.ocorridoEm.toISOString(),
    acao: registro.acao,
    atorTipo: registro.atorTipo,
    atorId: registro.atorId,
    organizacaoId: registro.organizacaoId,
    recursoTipo: registro.recursoTipo,
    recursoId: registro.recursoId,
    ip: registro.ip,
    rastreio: registro.rastreio,
    dados: registro.dados,
  };
}
