import { Test, type TestingModule } from '@nestjs/testing';
import { GERENCIADOR_TRANSACAO } from '../../src/compartilhado/aplicacao/gerenciador-transacao.porta';
import { REGISTRADOR_AUDITORIA } from '../../src/compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO } from '../../src/compartilhado/aplicacao/relogio.porta';
import { Dinheiro } from '../../src/compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../src/compartilhado/dominio/erro-dominio';
import {
  CASOS_DE_USO_ADMINISTRACAO,
  CONTROLADORES_ADMINISTRACAO,
} from '../../src/modulos/administracao/administracao.modulo';
import type { AtorPlataforma } from '../../src/modulos/administracao/aplicacao/ator-plataforma';
import {
  type NivelPedidoPlataforma,
  type Pagina,
  type PrazoLandingPlataforma,
  STATUS_PEDIDO_PLATAFORMA,
} from '../../src/modulos/administracao/aplicacao/contratos-plataforma';
import { OPCOES_ADMINISTRACAO } from '../../src/modulos/administracao/aplicacao/opcoes-administracao';
import {
  AUDITORIA_PLATAFORMA,
  type AuditoriaPlataformaPorta,
  type FiltroAuditoriaPlataforma,
  type RegistroAuditoriaPlataforma,
} from '../../src/modulos/administracao/aplicacao/portas/auditoria-plataforma.porta';
import {
  type AjusteRealizado,
  CARTEIRA_PLATAFORMA,
  type CarteiraPlataformaPorta,
  type FiltroLancamentosPlataforma,
  type LancamentoPlataforma,
  type ResumoFinanceiroPlataforma,
  type SaldoPlataforma,
} from '../../src/modulos/administracao/aplicacao/portas/carteira-plataforma.porta';
import {
  type AtivacaoWabaPlataforma,
  INTEGRACOES_PLATAFORMA,
  type IntegracoesPlataformaPorta,
} from '../../src/modulos/administracao/aplicacao/portas/integracoes-plataforma.porta';
import {
  type FiltroLandingsPlataforma,
  LANDINGS_PLATAFORMA,
  type LandingPlataforma,
  type LandingPlataformaDetalhe,
  type LandingsPlataformaPorta,
  type PrecoLandingPlataforma,
  type PublicacaoLandingPlataforma,
} from '../../src/modulos/administracao/aplicacao/portas/landings-plataforma.porta';
import {
  type EntradaBloqueioOrganizacao,
  type FiltroOrganizacoesPlataforma,
  ORGANIZACOES_PLATAFORMA,
  type OrganizacaoComMembros,
  type OrganizacaoPlataforma,
  type OrganizacoesPlataformaPorta,
  type VinculoUsuarioPlataforma,
} from '../../src/modulos/administracao/aplicacao/portas/organizacoes-plataforma.porta';
import {
  type ContagemPedidosPeriodo,
  type EstornoRealizado,
  type FiltroPedidosPlataforma,
  PEDIDOS_PLATAFORMA,
  type PedidoPlataforma,
  type PedidoPlataformaDetalhe,
  type PedidosPlataformaPorta,
  type PrecoNivelPlataforma,
  type SituacaoEstornoPlataforma,
} from '../../src/modulos/administracao/aplicacao/portas/pedidos-plataforma.porta';
import {
  type CotacaoPlataforma,
  type IndicadoresProvedorPlataforma,
  PROVEDORES_PLATAFORMA,
  type ProvedoresPlataformaPorta,
  type ProvedorPlataforma,
  type ResumoTentativasPedido,
  type TentativaPlataforma,
} from '../../src/modulos/administracao/aplicacao/portas/provedores-plataforma.porta';
import {
  type FiltroRecargasPlataforma,
  RECARGAS_PLATAFORMA,
  type RecargaPlataforma,
  type RecargasPlataformaPorta,
} from '../../src/modulos/administracao/aplicacao/portas/recargas-plataforma.porta';
import {
  type EntradaBloqueioUsuario,
  type FiltroUsuariosPlataforma,
  USUARIOS_PLATAFORMA,
  type UsuarioPlataforma,
  type UsuariosPlataformaPorta,
} from '../../src/modulos/administracao/aplicacao/portas/usuarios-plataforma.porta';
import type { CotacaoInformada } from '../../src/modulos/administracao/dominio/cotacao';
import type { Periodo } from '../../src/modulos/administracao/dominio/periodo';
import { AuditoriaFalsa, RelogioFalso, TransacaoFalsa } from './identidade';

// Falsos das portas da administração (spec 010): guardam os dados em memória e anotam as
// chamadas, para os testes conferirem o que a plataforma pediu a cada módulo dono.

export const ORG_A = '0193a3f2-0000-7000-8000-00000000a001';
export const ORG_B = '0193a3f2-0000-7000-8000-00000000a002';
export const USUARIO_SA = '0193a3f2-0000-7000-8000-00000000b001';
export const USUARIO_CLIENTE = '0193a3f2-0000-7000-8000-00000000b002';
export const PEDIDO_1 = '0193a3f2-0000-7000-8000-00000000c001';
export const PEDIDO_2 = '0193a3f2-0000-7000-8000-00000000c002';
export const LANDING_1 = '0193a3f2-0000-7000-8000-00000000d001';
export const PROVEDOR_SMS24H = '0193a3f2-0000-7000-8000-00000000e001';
export const PROVEDOR_SVN = '0193a3f2-0000-7000-8000-00000000e002';
export const MOTIVO = 'Pedido do cliente pelo suporte';
export const ATOR: AtorPlataforma = { usuarioId: USUARIO_SA, ip: '203.0.113.9', rastreio: 'r-1' };

const reais = (centavos: number): Dinheiro => Dinheiro.deCentavosNumero(centavos);
const DATA = new Date('2026-12-01T10:00:00.000Z');

function paginar<T>(itens: readonly T[], pagina: number, tamanho: number): Pagina<T> {
  const inicio = (pagina - 1) * tamanho;
  return { itens: itens.slice(inicio, inicio + tamanho), total: itens.length, pagina, tamanho };
}

// ------------------------------------------------------------------------------ exemplos

export function provedorExemplo(extra: Partial<ProvedorPlataforma> = {}): ProvedorPlataforma {
  return {
    id: PROVEDOR_SMS24H,
    codigo: 'SMS24H',
    nome: 'sms24h',
    configurado: true,
    ativo: true,
    prioridade: 10,
    credenciaisConfiguradas: true,
    saldo: { valorCentavos: 1500, moeda: 'USD', valorBrlCentavos: 8150, lidoEm: DATA },
    foraDoRoteamentoAte: null,
    motivoRetirada: null,
    taxaEntrega: { percentual: 90, amostra: 50, origem: 'MEDIDA' },
    ...extra,
  };
}

export function pedidoExemplo(
  extra: Partial<PedidoPlataformaDetalhe> = {},
): PedidoPlataformaDetalhe {
  return {
    id: PEDIDO_1,
    organizacaoId: ORG_A,
    criadoPor: { usuarioId: USUARIO_CLIENTE, nome: 'Cliente' },
    origem: 'APP',
    nivel: 'GOLD',
    status: 'CONCLUIDO',
    motivoCancelamento: null,
    preco: reais(1000),
    capturado: reais(1000),
    estornado: Dinheiro.zero(),
    estornadoEm: null,
    numeroTelefone: '5511999990000',
    tentativaAtual: 1,
    tentativasMaximas: 3,
    janelaExpiraEm: new Date('2026-12-01T10:20:00.000Z'),
    codigoRecebidoEm: new Date('2026-12-01T10:02:00.000Z'),
    criadoEm: DATA,
    finalizadoEm: new Date('2026-12-01T10:03:00.000Z'),
    atualizadoEm: new Date('2026-12-01T10:03:00.000Z'),
    linhaDoTempo: [{ tipo: 'CRIADO', ocorridoEm: DATA, descricao: 'Pedido criado' }],
    ...extra,
  };
}

export function tentativaExemplo(extra: Partial<TentativaPlataforma> = {}): TentativaPlataforma {
  return {
    id: '0193a3f2-0000-7000-8000-00000000f001',
    ordem: 1,
    provedor: 'SMS24H',
    status: 'CONCLUIDA',
    motivoEncerramento: 'CODIGO_RECEBIDO',
    motivoFalha: null,
    numeroTelefone: '5511999990000',
    operadora: 'vivo',
    custoCentavos: 50,
    custoMoeda: 'USD',
    cotacao: '5.430000',
    custoBrlCentavos: 272,
    custoAdicionalBrlCentavos: 0,
    codigoRecebido: true,
    codigoRecebidoEm: new Date('2026-12-01T10:02:00.000Z'),
    criadoEm: DATA,
    finalizadaEm: new Date('2026-12-01T10:03:00.000Z'),
    ...extra,
  };
}

export function organizacaoExemplo(
  extra: Partial<OrganizacaoPlataforma> = {},
): OrganizacaoPlataforma {
  return {
    id: ORG_A,
    nome: 'Loja Azul',
    documentoTipo: 'CNPJ',
    documentoNumero: '12345678000195',
    emailContato: 'contato@lojaazul.com.br',
    telefone: null,
    status: 'ATIVA',
    bloqueadaEm: null,
    bloqueioMotivo: null,
    criadoEm: DATA,
    atualizadoEm: DATA,
    ...extra,
  };
}

export function usuarioExemplo(extra: Partial<UsuarioPlataforma> = {}): UsuarioPlataforma {
  return {
    id: USUARIO_CLIENTE,
    nome: 'Cliente',
    email: 'cliente@exemplo.com.br',
    documento: { tipo: 'CPF', numero: '52998224725' },
    emailConfirmado: true,
    doisFatoresAtivo: false,
    status: 'ATIVO',
    perfilPlataforma: null,
    ultimoLoginEm: null,
    bloqueadoEm: null,
    bloqueioMotivo: null,
    criadoEm: DATA,
    ...extra,
  };
}

export function landingExemplo(extra: Partial<LandingPlataforma> = {}): LandingPlataforma {
  return {
    id: LANDING_1,
    organizacaoId: ORG_A,
    nome: 'Página da loja',
    slug: 'loja-azul',
    status: 'PUBLICADA',
    url: 'https://loja-azul.lp.cronn.dev',
    conteudo: { titulo: 'Loja Azul' },
    publicadaPrimeiraVezEm: DATA,
    venceEm: new Date('2026-12-04T10:00:00.000Z'),
    retiradaEm: null,
    retiradaMotivo: null,
    criadoPorUsuarioId: USUARIO_CLIENTE,
    criadoEm: DATA,
    atualizadoEm: DATA,
    ...extra,
  };
}

export function lancamentoExemplo(extra: Partial<LancamentoPlataforma> = {}): LancamentoPlataforma {
  return {
    id: '0193a3f2-0000-7000-8000-0000000a0001',
    tipo: 'CAPTURA',
    valor: reais(1000),
    efeitoDisponivel: Dinheiro.zero(),
    efeitoReservado: reais(-1000),
    saldoDisponivelApos: reais(4000),
    saldoReservadoApos: Dinheiro.zero(),
    referencia: { tipo: 'PEDIDO', id: PEDIDO_1 },
    descricao: 'Pedido Gold',
    motivo: null,
    autor: { tipo: 'SISTEMA', id: null },
    criadoEm: DATA,
    ...extra,
  };
}

// --------------------------------------------------------------------------- provedores

export class ProvedoresPlataformaMemoria implements ProvedoresPlataformaPorta {
  provedores: ProvedorPlataforma[] = [
    provedorExemplo(),
    provedorExemplo({
      id: PROVEDOR_SVN,
      codigo: 'SVN',
      nome: 'svn',
      ativo: false,
      prioridade: 20,
      saldo: null,
    }),
  ];
  indicadores: IndicadoresProvedorPlataforma[] = [];
  readonly tentativas = new Map<string, TentativaPlataforma[]>();
  readonly resumos = new Map<string, ResumoTentativasPedido>();
  cotacao: CotacaoPlataforma = {
    valor: '5.430000',
    referenciaEm: '2026-12-02',
    origem: 'AMBIENTE',
    desatualizada: false,
  };
  readonly chamadas: string[] = [];
  readonly periodos: Periodo[] = [];
  pedidosResumidos: string[][] = [];
  constructor(private readonly relogio: RelogioFalso) {}

  listar(): Promise<ProvedorPlataforma[]> {
    return Promise.resolve(this.provedores.map((provedor) => ({ ...provedor })));
  }
  ativar(codigo: string): Promise<void> {
    this.chamadas.push(`ativar:${codigo}`);
    this.alterar(codigo, { ativo: true });
    return Promise.resolve();
  }
  desativar(codigo: string): Promise<void> {
    this.chamadas.push(`desativar:${codigo}`);
    this.alterar(codigo, { ativo: false });
    return Promise.resolve();
  }
  definirPrioridade(codigo: string, prioridade: number): Promise<void> {
    this.chamadas.push(`prioridade:${codigo}:${String(prioridade)}`);
    this.alterar(codigo, { prioridade });
    return Promise.resolve();
  }
  gravarCredenciais(
    codigo: string,
    credenciais: { credencial: string; segredoWebhook?: string },
  ): Promise<{ atualizadoEm: Date }> {
    this.chamadas.push(`credenciais:${codigo}:${Object.keys(credenciais).join(',')}`);
    this.alterar(codigo, { credenciaisConfiguradas: true });
    return Promise.resolve({ atualizadoEm: this.relogio.agora() });
  }
  solicitarSaldo(codigo: string): Promise<{ solicitadoEm: Date }> {
    this.chamadas.push(`saldo:${codigo}`);
    return Promise.resolve({ solicitadoEm: this.relogio.agora() });
  }
  resumirPeriodo(periodo: Periodo): Promise<IndicadoresProvedorPlataforma[]> {
    this.periodos.push(periodo);
    return Promise.resolve(this.indicadores);
  }
  tentativasDoPedido(pedidoId: string): Promise<TentativaPlataforma[]> {
    return Promise.resolve(this.tentativas.get(pedidoId) ?? []);
  }
  resumirPorPedidos(pedidoIds: readonly string[]): Promise<Map<string, ResumoTentativasPedido>> {
    this.pedidosResumidos.push([...pedidoIds]);
    const encontrados = pedidoIds.flatMap((id) => {
      const resumo = this.resumos.get(id);
      return resumo === undefined ? [] : [[id, resumo] as const];
    });
    return Promise.resolve(new Map(encontrados));
  }
  cotacaoVigente(): Promise<CotacaoPlataforma> {
    return Promise.resolve({ ...this.cotacao });
  }
  registrarCotacao(cotacao: CotacaoInformada): Promise<void> {
    this.chamadas.push(`cotacao:${cotacao.valor}:${cotacao.referenciaEm}`);
    this.cotacao = {
      valor: `${cotacao.valor}00`,
      referenciaEm: cotacao.referenciaEm,
      origem: 'REGISTRADA',
      desatualizada: false,
    };
    return Promise.resolve();
  }
  private alterar(codigo: string, mudanca: Partial<ProvedorPlataforma>): void {
    this.provedores = this.provedores.map((provedor) =>
      provedor.codigo === codigo ? { ...provedor, ...mudanca } : provedor,
    );
  }
}

// ------------------------------------------------------------------------------ pedidos

export class PedidosPlataformaMemoria implements PedidosPlataformaPorta {
  pedidos: PedidoPlataformaDetalhe[] = [];
  precos: PrecoNivelPlataforma[] = [
    { nivel: 'BRONZE', preco: reais(500), atualizadoEm: DATA, atualizadoPorUsuarioId: null },
    { nivel: 'SILVER', preco: null, atualizadoEm: null, atualizadoPorUsuarioId: null },
    { nivel: 'GOLD', preco: reais(1000), atualizadoEm: DATA, atualizadoPorUsuarioId: null },
  ];
  contagem: ContagemPedidosPeriodo = {
    total: 0,
    porStatus: Object.fromEntries(STATUS_PEDIDO_PLATAFORMA.map((status) => [status, 0])) as Record<
      (typeof STATUS_PEDIDO_PLATAFORMA)[number],
      number
    >,
  };
  saldoDisponivel = reais(5000);
  readonly filtros: FiltroPedidosPlataforma[] = [];
  readonly estornos: { pedidoId: string; valor: Dinheiro; motivo: string; ator: AtorPlataforma }[] =
    [];
  readonly periodos: Periodo[] = [];
  private lancamentos = 0;
  constructor(private readonly relogio: RelogioFalso) {}

  listar(filtro: FiltroPedidosPlataforma): Promise<Pagina<PedidoPlataforma>> {
    this.filtros.push(filtro);
    const filtrados = this.pedidos.filter(
      (pedido) =>
        (filtro.organizacaoId === undefined || pedido.organizacaoId === filtro.organizacaoId) &&
        (filtro.status === undefined || filtro.status.includes(pedido.status)) &&
        (filtro.nivel === undefined || pedido.nivel === filtro.nivel),
    );
    return Promise.resolve(paginar(filtrados, filtro.pagina, filtro.tamanho));
  }
  obter(pedidoId: string): Promise<PedidoPlataformaDetalhe | null> {
    return Promise.resolve(this.pedidos.find((pedido) => pedido.id === pedidoId) ?? null);
  }
  situacaoEstorno(pedidoId: string): Promise<SituacaoEstornoPlataforma | null> {
    const pedido = this.pedidos.find((item) => item.id === pedidoId);
    if (pedido === undefined) return Promise.resolve(null);
    return Promise.resolve({
      organizacaoId: pedido.organizacaoId,
      capturado: pedido.capturado,
      estornado: pedido.estornado,
      estornavel: pedido.capturado.subtrair(pedido.estornado),
    });
  }
  estornar(entrada: {
    pedidoId: string;
    organizacaoId: string;
    valor: Dinheiro;
    motivo: string;
    ator: AtorPlataforma;
  }): Promise<EstornoRealizado> {
    this.estornos.push(entrada);
    const pedido = this.pedidos.find((item) => item.id === entrada.pedidoId);
    if (pedido === undefined) throw new Error('pedido inexistente no falso');
    pedido.estornado = pedido.estornado.somar(entrada.valor);
    pedido.estornadoEm = this.relogio.agora();
    this.saldoDisponivel = this.saldoDisponivel.somar(entrada.valor);
    this.lancamentos += 1;
    return Promise.resolve({
      lancamentoId: `0193a3f2-0000-7000-8000-0000000b${String(this.lancamentos).padStart(4, '0')}`,
      estornadoTotal: pedido.estornado,
      saldoDisponivel: this.saldoDisponivel,
    });
  }
  resumirPeriodo(periodo: Periodo): Promise<ContagemPedidosPeriodo> {
    this.periodos.push(periodo);
    return Promise.resolve(this.contagem);
  }
  /** Como a 006 (`STATUS_EM_ANDAMENTO`, o do limite de 30): sem código e não finalizado. */
  contarEmAndamento(organizacaoId: string): Promise<number> {
    return Promise.resolve(
      this.pedidos.filter(
        (pedido) =>
          pedido.organizacaoId === organizacaoId &&
          (pedido.status === 'CRIADO' || pedido.status === 'AGUARDANDO_CODIGO'),
      ).length,
    );
  }
  precosNiveis(): Promise<PrecoNivelPlataforma[]> {
    return Promise.resolve(this.precos.map((preco) => ({ ...preco })));
  }
  definirPrecoNivel(
    nivel: NivelPedidoPlataforma,
    preco: Dinheiro | null,
    ator: AtorPlataforma,
  ): Promise<PrecoNivelPlataforma> {
    const novo: PrecoNivelPlataforma = {
      nivel,
      preco,
      atualizadoEm: this.relogio.agora(),
      atualizadoPorUsuarioId: ator.usuarioId,
    };
    this.precos = this.precos.map((atual) => (atual.nivel === nivel ? novo : atual));
    return Promise.resolve(novo);
  }
}

// ----------------------------------------------------------------------------- carteira

export class CarteiraPlataformaMemoria implements CarteiraPlataformaPorta {
  readonly saldos = new Map<string, SaldoPlataforma>();
  lancamentosGravados: (LancamentoPlataforma & { organizacaoId: string })[] = [];
  resumo: ResumoFinanceiroPlataforma = {
    receitaPedidos: Dinheiro.zero(),
    receitaLandings: Dinheiro.zero(),
    estornos: Dinheiro.zero(),
    estornosPedidos: Dinheiro.zero(),
    ajustesCredito: Dinheiro.zero(),
    ajustesDebito: Dinheiro.zero(),
  };
  readonly ajustes: { organizacaoId: string; valor: Dinheiro; motivo: string }[] = [];
  readonly filtros: FiltroLancamentosPlataforma[] = [];
  readonly periodos: Periodo[] = [];
  /** Erro que o próximo `ajustar` lança (simula falha da 004). */
  erroNoAjuste: Error | null = null;

  saldo(organizacaoId: string): Promise<SaldoPlataforma> {
    return Promise.resolve(
      this.saldos.get(organizacaoId) ?? { disponivel: Dinheiro.zero(), reservado: Dinheiro.zero() },
    );
  }
  async ajustar(entrada: {
    organizacaoId: string;
    valor: Dinheiro;
    motivo: string;
  }): Promise<AjusteRealizado> {
    if (this.erroNoAjuste !== null) throw this.erroNoAjuste;
    const atual = await this.saldo(entrada.organizacaoId);
    const disponivel = atual.disponivel.somar(entrada.valor);
    if (disponivel.centavos < 0n) {
      throw new ErroDominio({
        codigo: 'CARTEIRA_AJUSTE_SALDO_NEGATIVO',
        tipo: 'REGRA_NEGOCIO',
        mensagemUsuario: 'Saldo negativo.',
      });
    }
    this.saldos.set(entrada.organizacaoId, { disponivel, reservado: atual.reservado });
    this.ajustes.push(entrada);
    return {
      lancamentoId: `0193a3f2-0000-7000-8000-0000000c${String(this.ajustes.length).padStart(4, '0')}`,
      saldoDisponivel: disponivel,
      saldoReservado: atual.reservado,
    };
  }
  lancamentos(filtro: FiltroLancamentosPlataforma): Promise<Pagina<LancamentoPlataforma>> {
    this.filtros.push(filtro);
    const filtrados = this.lancamentosGravados.filter(
      (lancamento) =>
        lancamento.organizacaoId === filtro.organizacaoId &&
        (filtro.tipos === undefined || filtro.tipos.includes(lancamento.tipo)),
    );
    return Promise.resolve(paginar(filtrados, filtro.pagina, filtro.tamanho));
  }
  lancamentosDoPedido(organizacaoId: string, pedidoId: string): Promise<LancamentoPlataforma[]> {
    return Promise.resolve(
      this.lancamentosGravados.filter(
        (lancamento) =>
          lancamento.organizacaoId === organizacaoId &&
          lancamento.referencia.tipo === 'PEDIDO' &&
          lancamento.referencia.id === pedidoId,
      ),
    );
  }
  resumirPeriodo(periodo: Periodo): Promise<ResumoFinanceiroPlataforma> {
    this.periodos.push(periodo);
    return Promise.resolve(this.resumo);
  }
}

// ----------------------------------------------------------------------------- recargas

export class RecargasPlataformaMemoria implements RecargasPlataformaPorta {
  recargas: RecargaPlataforma[] = [];
  resumo = { quantidade: 0, valor: Dinheiro.zero() };
  readonly filtros: FiltroRecargasPlataforma[] = [];
  readonly periodos: Periodo[] = [];

  listar(filtro: FiltroRecargasPlataforma): Promise<Pagina<RecargaPlataforma>> {
    this.filtros.push(filtro);
    const filtradas = this.recargas.filter(
      (recarga) =>
        (filtro.organizacaoId === undefined || recarga.organizacaoId === filtro.organizacaoId) &&
        (filtro.status === undefined || recarga.status === filtro.status),
    );
    return Promise.resolve(paginar(filtradas, filtro.pagina, filtro.tamanho));
  }
  resumirPeriodo(periodo: Periodo): Promise<{ quantidade: number; valor: Dinheiro }> {
    this.periodos.push(periodo);
    return Promise.resolve(this.resumo);
  }
}

// ----------------------------------------------------------------------------- landings

export class LandingsPlataformaMemoria implements LandingsPlataformaPorta {
  landings: LandingPlataforma[] = [];
  readonly publicacoes = new Map<string, PublicacaoLandingPlataforma[]>();
  precosGravados: PrecoLandingPlataforma[] = [
    { prazoHoras: 24, preco: reais(1500), atualizadoEm: DATA, atualizadoPorUsuarioId: null },
  ];
  readonly retiradas: { landingId: string; motivo: string; ator: AtorPlataforma }[] = [];
  readonly filtros: FiltroLandingsPlataforma[] = [];
  constructor(private readonly relogio: RelogioFalso) {}

  listar(filtro: FiltroLandingsPlataforma): Promise<Pagina<LandingPlataforma>> {
    this.filtros.push(filtro);
    const filtradas = this.landings.filter(
      (landing) =>
        (filtro.organizacaoId === undefined || landing.organizacaoId === filtro.organizacaoId) &&
        (filtro.status === undefined || landing.status === filtro.status) &&
        (filtro.slug === undefined || (landing.slug ?? '').includes(filtro.slug)),
    );
    return Promise.resolve(paginar(filtradas, filtro.pagina, filtro.tamanho));
  }
  obter(landingId: string): Promise<LandingPlataformaDetalhe | null> {
    const landing = this.landings.find((item) => item.id === landingId);
    if (landing === undefined) return Promise.resolve(null);
    return Promise.resolve({ landing, publicacoes: this.publicacoes.get(landingId) ?? [] });
  }
  retirar(entrada: { landingId: string; motivo: string; ator: AtorPlataforma }): Promise<boolean> {
    const landing = this.landings.find((item) => item.id === entrada.landingId);
    if (landing === undefined) return Promise.resolve(false);
    this.retiradas.push(entrada);
    landing.status = 'RETIRADA';
    landing.retiradaEm = this.relogio.agora();
    landing.retiradaMotivo = entrada.motivo;
    return Promise.resolve(true);
  }
  contarDaOrganizacao(organizacaoId: string): Promise<number> {
    return Promise.resolve(
      this.landings.filter((landing) => landing.organizacaoId === organizacaoId).length,
    );
  }
  precos(): Promise<PrecoLandingPlataforma[]> {
    return Promise.resolve(this.precosGravados.map((preco) => ({ ...preco })));
  }
  definirPreco(
    prazoHoras: PrazoLandingPlataforma,
    preco: Dinheiro,
    ator: AtorPlataforma,
  ): Promise<PrecoLandingPlataforma> {
    const novo = {
      prazoHoras,
      preco,
      atualizadoEm: this.relogio.agora(),
      atualizadoPorUsuarioId: ator.usuarioId,
    };
    this.precosGravados = [
      ...this.precosGravados.filter((atual) => atual.prazoHoras !== prazoHoras),
      novo,
    ];
    return Promise.resolve(novo);
  }
}

// ------------------------------------------------------------------------- organizações

export class OrganizacoesPlataformaMemoria implements OrganizacoesPlataformaPorta {
  organizacoes: OrganizacaoComMembros[] = [];
  readonly vinculos = new Map<string, VinculoUsuarioPlataforma[]>();
  readonly mudancas: { tipo: 'bloquear' | 'desbloquear'; entrada: EntradaBloqueioOrganizacao }[] =
    [];
  readonly filtros: FiltroOrganizacoesPlataforma[] = [];
  constructor(private readonly relogio: RelogioFalso) {}

  listar(filtro: FiltroOrganizacoesPlataforma): Promise<Pagina<OrganizacaoPlataforma>> {
    this.filtros.push(filtro);
    const filtradas = this.organizacoes
      .map((item) => item.organizacao)
      .filter((organizacao) => filtro.status === undefined || organizacao.status === filtro.status);
    return Promise.resolve(paginar(filtradas, filtro.pagina, filtro.tamanho));
  }
  obter(organizacaoId: string): Promise<OrganizacaoComMembros | null> {
    return Promise.resolve(
      this.organizacoes.find((item) => item.organizacao.id === organizacaoId) ?? null,
    );
  }
  existe(organizacaoId: string): Promise<boolean> {
    return Promise.resolve(this.organizacoes.some((item) => item.organizacao.id === organizacaoId));
  }
  nomes(organizacaoIds: readonly string[]): Promise<Map<string, string>> {
    return Promise.resolve(
      new Map(
        this.organizacoes
          .filter((item) => organizacaoIds.includes(item.organizacao.id))
          .map((item) => [item.organizacao.id, item.organizacao.nome]),
      ),
    );
  }
  bloquear(entrada: EntradaBloqueioOrganizacao): Promise<boolean> {
    return this.mudar('bloquear', entrada);
  }
  desbloquear(entrada: EntradaBloqueioOrganizacao): Promise<boolean> {
    return this.mudar('desbloquear', entrada);
  }
  organizacoesDoUsuario(usuarioId: string): Promise<VinculoUsuarioPlataforma[]> {
    return Promise.resolve(this.vinculos.get(usuarioId) ?? []);
  }
  private mudar(
    tipo: 'bloquear' | 'desbloquear',
    entrada: EntradaBloqueioOrganizacao,
  ): Promise<boolean> {
    const item = this.organizacoes.find((atual) => atual.organizacao.id === entrada.organizacaoId);
    if (item === undefined) return Promise.resolve(false);
    this.mudancas.push({ tipo, entrada });
    const bloquear = tipo === 'bloquear';
    item.organizacao = {
      ...item.organizacao,
      status: bloquear ? 'BLOQUEADA' : 'ATIVA',
      bloqueadaEm: bloquear ? this.relogio.agora() : null,
      bloqueioMotivo: bloquear ? entrada.motivo : null,
    };
    return Promise.resolve(true);
  }
}

// ----------------------------------------------------------------------------- usuários

export class UsuariosPlataformaMemoria implements UsuariosPlataformaPorta {
  usuarios: UsuarioPlataforma[] = [];
  readonly mudancas: { tipo: 'bloquear' | 'desbloquear'; entrada: EntradaBloqueioUsuario }[] = [];
  readonly filtros: FiltroUsuariosPlataforma[] = [];
  constructor(private readonly relogio: RelogioFalso) {}

  listar(filtro: FiltroUsuariosPlataforma): Promise<Pagina<UsuarioPlataforma>> {
    this.filtros.push(filtro);
    const filtrados = this.usuarios.filter(
      (usuario) =>
        (filtro.status === undefined || usuario.status === filtro.status) &&
        (filtro.perfilPlataforma === undefined ||
          usuario.perfilPlataforma === filtro.perfilPlataforma),
    );
    return Promise.resolve(paginar(filtrados, filtro.pagina, filtro.tamanho));
  }
  obter(usuarioId: string): Promise<UsuarioPlataforma | null> {
    return Promise.resolve(this.usuarios.find((usuario) => usuario.id === usuarioId) ?? null);
  }
  bloquear(entrada: EntradaBloqueioUsuario): Promise<boolean> {
    return this.mudar('bloquear', entrada);
  }
  desbloquear(entrada: EntradaBloqueioUsuario): Promise<boolean> {
    return this.mudar('desbloquear', entrada);
  }
  private mudar(
    tipo: 'bloquear' | 'desbloquear',
    entrada: EntradaBloqueioUsuario,
  ): Promise<boolean> {
    const indice = this.usuarios.findIndex((usuario) => usuario.id === entrada.usuarioId);
    const usuario = this.usuarios[indice];
    if (usuario === undefined) return Promise.resolve(false);
    this.mudancas.push({ tipo, entrada });
    const bloquear = tipo === 'bloquear';
    this.usuarios[indice] = {
      ...usuario,
      status: bloquear ? 'BLOQUEADO' : 'ATIVO',
      bloqueadoEm: bloquear ? this.relogio.agora() : null,
      bloqueioMotivo: bloquear ? entrada.motivo : null,
    };
    return Promise.resolve(true);
  }
}

// ---------------------------------------------------------------- auditoria e integrações

export class AuditoriaPlataformaMemoria implements AuditoriaPlataformaPorta {
  registros: RegistroAuditoriaPlataforma[] = [];
  readonly filtros: FiltroAuditoriaPlataforma[] = [];

  listar(filtro: FiltroAuditoriaPlataforma): Promise<Pagina<RegistroAuditoriaPlataforma>> {
    this.filtros.push(filtro);
    const filtrados = this.registros.filter(
      (registro) => filtro.acao === undefined || registro.acao === filtro.acao,
    );
    return Promise.resolve(paginar(filtrados, filtro.pagina, filtro.tamanho));
  }
}

export class IntegracoesPlataformaMemoria implements IntegracoesPlataformaPorta {
  /** Por organização; `null` simula a Meta desativada. */
  readonly bms = new Map<string, number | null>();
  readonly ativacoes = new Map<string, AtivacaoWabaPlataforma>();
  readonly chaves = new Map<string, number>();

  contarBms(organizacaoId: string): Promise<number | null> {
    const bms = this.bms.get(organizacaoId);
    return Promise.resolve(bms === undefined ? 0 : bms);
  }
  ativacaoDoPedido(
    organizacaoId: string,
    pedidoId: string,
  ): Promise<AtivacaoWabaPlataforma | null> {
    return Promise.resolve(this.ativacoes.get(`${organizacaoId}:${pedidoId}`) ?? null);
  }
  contarChavesAtivas(organizacaoId: string): Promise<number> {
    return Promise.resolve(this.chaves.get(organizacaoId) ?? 0);
  }
}

// ---------------------------------------------------------------------------------- kit

export interface FalsosAdministracao {
  relogio: RelogioFalso;
  auditoria: AuditoriaFalsa;
  transacao: TransacaoFalsa;
  provedores: ProvedoresPlataformaMemoria;
  pedidos: PedidosPlataformaMemoria;
  carteira: CarteiraPlataformaMemoria;
  recargas: RecargasPlataformaMemoria;
  landings: LandingsPlataformaMemoria;
  organizacoes: OrganizacoesPlataformaMemoria;
  usuarios: UsuariosPlataformaMemoria;
  trilha: AuditoriaPlataformaMemoria;
  integracoes: IntegracoesPlataformaMemoria;
}

export interface KitAdministracao {
  modulo: TestingModule;
  falsos: FalsosAdministracao;
}

/** Casos de uso e controladores da administração sobre os falsos das portas. */
export async function criarKitAdministracao(
  opcoes: { ajusteMaximoCentavos?: number } = {},
): Promise<KitAdministracao> {
  const relogio = new RelogioFalso();
  const falsos: FalsosAdministracao = {
    relogio,
    auditoria: new AuditoriaFalsa(),
    transacao: new TransacaoFalsa(),
    provedores: new ProvedoresPlataformaMemoria(relogio),
    pedidos: new PedidosPlataformaMemoria(relogio),
    carteira: new CarteiraPlataformaMemoria(),
    recargas: new RecargasPlataformaMemoria(),
    landings: new LandingsPlataformaMemoria(relogio),
    organizacoes: new OrganizacoesPlataformaMemoria(relogio),
    usuarios: new UsuariosPlataformaMemoria(relogio),
    trilha: new AuditoriaPlataformaMemoria(),
    integracoes: new IntegracoesPlataformaMemoria(),
  };
  const modulo = await Test.createTestingModule({
    controllers: CONTROLADORES_ADMINISTRACAO,
    providers: [
      ...CASOS_DE_USO_ADMINISTRACAO,
      { provide: RELOGIO, useValue: falsos.relogio },
      { provide: REGISTRADOR_AUDITORIA, useValue: falsos.auditoria },
      { provide: GERENCIADOR_TRANSACAO, useValue: falsos.transacao },
      {
        provide: OPCOES_ADMINISTRACAO,
        useValue: { ajusteMaximo: reais(opcoes.ajusteMaximoCentavos ?? 1_000_000) },
      },
      { provide: PROVEDORES_PLATAFORMA, useValue: falsos.provedores },
      { provide: PEDIDOS_PLATAFORMA, useValue: falsos.pedidos },
      { provide: CARTEIRA_PLATAFORMA, useValue: falsos.carteira },
      { provide: RECARGAS_PLATAFORMA, useValue: falsos.recargas },
      { provide: LANDINGS_PLATAFORMA, useValue: falsos.landings },
      { provide: ORGANIZACOES_PLATAFORMA, useValue: falsos.organizacoes },
      { provide: USUARIOS_PLATAFORMA, useValue: falsos.usuarios },
      { provide: AUDITORIA_PLATAFORMA, useValue: falsos.trilha },
      { provide: INTEGRACOES_PLATAFORMA, useValue: falsos.integracoes },
    ],
  }).compile();
  return { modulo, falsos };
}

/** Organização com membros no falso de organizações. */
export function semearOrganizacaoPlataforma(
  falsos: FalsosAdministracao,
  extra: Partial<OrganizacaoPlataforma> = {},
): OrganizacaoPlataforma {
  const organizacao = organizacaoExemplo(extra);
  falsos.organizacoes.organizacoes.push({
    organizacao,
    membros: [
      {
        usuarioId: USUARIO_CLIENTE,
        nome: 'Cliente',
        email: 'cliente@exemplo.com.br',
        perfil: 'ADMIN',
        status: 'ATIVO',
        ultimoAcessoEm: null,
        criadoEm: organizacao.criadoEm,
      },
    ],
    totalMembros: 1,
  });
  return organizacao;
}
