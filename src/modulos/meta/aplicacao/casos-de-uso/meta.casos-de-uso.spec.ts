import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  AGORA,
  AuditoriaMemoria,
  CifradorFalso,
  GeradorIdSequencial,
  RelogioFalso,
} from '../../../../../test/falsos/provedores.falsos';
import type { GerenciadorTransacao } from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import type {
  EventoTempoReal,
  PublicadorTempoReal,
} from '../../../../compartilhado/aplicacao/tempo-real.porta';
import { ErroDominio } from '../../../../compartilhado/dominio/erro-dominio';
import { AtivacaoWaba, type PropsAtivacaoWaba } from '../../dominio/ativacao-waba.entidade';
import type { BmMeta, NumeroWaba, WabaMeta } from '../../dominio/conta-meta';
import { FalhaMeta } from '../../dominio/falha-meta';
import { NomeExibicao } from '../../dominio/nome-exibicao';
import { type CodigoErroAtivacao, MENSAGENS_ATIVACAO } from '../../dominio/tradutor-erro-meta';
import { exigirMetaHabilitada, type OpcoesMeta } from '../opcoes-meta';
import type { AgendadorMetaPorta } from '../portas/agendador-meta.porta';
import type { AtivacaoWabaRepositorio, FiltroAtivacoes } from '../portas/ativacao-waba.repositorio';
import type { BmMetaRepositorio } from '../portas/bm-meta.repositorio';
import type { GeradorPinPorta } from '../portas/gerador-pin.porta';
import type {
  BmDaConta,
  BmGraph,
  MetaGraphPorta,
  NumeroGraph,
  OrigemWaba,
  TokenInspecionado,
  WabaGraph,
} from '../portas/meta-graph.porta';
import type { AvisoAtivacao, NotificadorMetaPorta } from '../portas/notificador-meta.porta';
import type {
  DadosNumeroWaba,
  NumeroSincronizado,
  NumeroWabaRepositorio,
} from '../portas/numero-waba.repositorio';
import type { PedidoConsultado, PedidosConsultaPorta } from '../portas/pedidos-consulta.porta';
import type {
  TentativaConexaoMeta,
  TentativaConexaoMetaPorta,
} from '../portas/tentativa-conexao-meta.porta';
import type { WabaMetaRepositorio } from '../portas/waba-meta.repositorio';
import type {
  AssinaturaWebhookMetaPorta,
  DeduplicadorWebhookMetaPorta,
} from '../portas/webhook-meta.porta';
import { AgendarSincronizacoesCasoDeUso } from './agendar-sincronizacoes.caso-de-uso';
import {
  AvancarAtivacaoWabaCasoDeUso,
  EXECUCAO_ABANDONADA_MS,
} from './avancar-ativacao-waba.caso-de-uso';
import {
  ConectarBmsCasoDeUso,
  type EntradaConectarBms,
  MAXIMO_BMS_POR_CONEXAO,
} from './conectar-bms.caso-de-uso';
import { AVISO_DESCONEXAO, DesconectarBmCasoDeUso } from './desconectar-bm.caso-de-uso';
import {
  IniciarConexaoMetaCasoDeUso,
  VALIDADE_CONEXAO_META_SEGUNDOS,
} from './iniciar-conexao-meta.caso-de-uso';
import { ListarAtivacoesWabaCasoDeUso } from './listar-ativacoes-waba.caso-de-uso';
import { ListarBmsCasoDeUso } from './listar-bms.caso-de-uso';
import { ListarNumerosWabaCasoDeUso } from './listar-numeros-waba.caso-de-uso';
import { ListarWabasCasoDeUso } from './listar-wabas.caso-de-uso';
import { MarcarBmExigeReautorizacaoCasoDeUso } from './marcar-bm-exige-reautorizacao.caso-de-uso';
import { ObterAtivacaoWabaCasoDeUso } from './obter-ativacao-waba.caso-de-uso';
import { ObterBmCasoDeUso } from './obter-bm.caso-de-uso';
import { ObterConfiguracaoMetaCasoDeUso } from './obter-configuracao-meta.caso-de-uso';
import {
  type EntradaPrepararAtivacao,
  PrepararAtivacaoWabaCasoDeUso,
} from './preparar-ativacao-waba.caso-de-uso';
import {
  type AlteracaoWebhookMeta,
  ProcessarWebhookMetaCasoDeUso,
} from './processar-webhook-meta.caso-de-uso';
import {
  DEDUPLICACAO_WEBHOOK_META_SEGUNDOS,
  ReceberWebhookMetaCasoDeUso,
} from './receber-webhook-meta.caso-de-uso';
import { SinalizarAtivacaoPedidoCasoDeUso } from './sinalizar-ativacao-pedido.caso-de-uso';
import { SincronizarBmCasoDeUso } from './sincronizar-bm.caso-de-uso';
import {
  PENDENCIA_SINCRONIZACAO_MAXIMA_MS,
  SolicitarSincronizacaoBmCasoDeUso,
} from './solicitar-sincronizacao-bm.caso-de-uso';
import {
  ATIVACAO_PARADA_MS,
  LOTE_VARREDURA_ATIVACOES,
  VarrerAtivacoesPendentesCasoDeUso,
} from './varrer-ativacoes-pendentes.caso-de-uso';
import { AVISO_PIN, VerPinAtivacaoCasoDeUso } from './ver-pin-ativacao.caso-de-uso';
import { VerificarWebhookMetaCasoDeUso } from './verificar-webhook-meta.caso-de-uso';

// ---------------------------------------------------------------------------------------------
// Dados de base
// ---------------------------------------------------------------------------------------------

const ORG = 'org-1';
const OUTRA_ORG = 'org-2';
const USUARIO = 'usuario-1';
const BM_ID = 'bm-1';
const WABA_ID = 'waba-1';
const META_BM = 'meta-bm-1';
const META_WABA = 'meta-waba-1';
const PEDIDO_ID = 'pedido-1';
const ATIVACAO_ID = 'ativ-1';
const NUMERO = '+5511988887777';
const TOKEN = 'token-1';
const MINUTO = 60_000;
const HORA = 60 * MINUTO;

/** Passa o falso no lugar do tipo exigido (o caso de uso só usa o que o falso implementa). */
function como(valor: unknown): never {
  return valor as never;
}

function em(ms: number): Date {
  return new Date(AGORA.getTime() + ms);
}

/** Id do `GeradorIdSequencial` na n-ésima chamada. */
function idGerado(n: number): string {
  return `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
}

function falha(codigo: number | null, statusHttp: number | null = 400): FalhaMeta {
  return new FalhaMeta('teste', codigo, null, statusHttp);
}

function opcoesMeta(mudancas: Partial<OpcoesMeta> = {}): OpcoesMeta {
  return {
    habilitado: true,
    tokenVerificacaoWebhook: 'verifica-1',
    sincronizacaoIntervaloMinimoMs: MINUTO,
    ativacaoTentativas: 5,
    ativacaoPrazoMaximoMs: 24 * HORA,
    ...mudancas,
  };
}

function bm(mudancas: Partial<BmMeta> = {}): BmMeta {
  const id = mudancas.id ?? BM_ID;
  return {
    id,
    organizacaoId: ORG,
    metaBmId: META_BM,
    nome: 'BM Loja',
    status: 'CONECTADA',
    tokenCifrado: `cifrado(meta-token:${id})${TOKEN}`,
    limiteMensagens: null,
    maxNumeros: null,
    motivoReautorizacao: null,
    conectadaEm: em(-24 * HORA),
    conectadaPorUsuarioId: USUARIO,
    reautorizadaEm: null,
    ultimaSincronizacaoEm: null,
    sincronizacaoSolicitadaEm: null,
    erroSincronizacao: null,
    criadoEm: em(-24 * HORA),
    atualizadoEm: em(-24 * HORA),
    ...mudancas,
  };
}

function waba(mudancas: Partial<WabaMeta> = {}): WabaMeta {
  return {
    id: WABA_ID,
    organizacaoId: ORG,
    bmId: BM_ID,
    metaWabaId: META_WABA,
    nome: 'WABA Loja',
    saude: 'AVAILABLE',
    motivosSaude: [],
    situacaoConta: 'NORMAL',
    limiteMensagens: null,
    ultimoAlertaTipo: null,
    ultimoAlertaEm: null,
    webhooksAssinadosEm: em(-24 * HORA),
    sincronizadaEm: null,
    criadoEm: em(-24 * HORA),
    atualizadoEm: em(-24 * HORA),
    ...mudancas,
  };
}

function numero(mudancas: Partial<NumeroWaba> = {}): NumeroWaba {
  return {
    id: 'num-local-1',
    organizacaoId: ORG,
    wabaId: WABA_ID,
    metaNumeroId: 'meta-num-1',
    waacId: null,
    numeroExibicao: '+55 11 98888-7777',
    nomeVerificado: 'Loja Exemplo',
    statusNome: 'APPROVED',
    nomeSolicitado: null,
    decisaoNome: null,
    motivoRecusaNome: null,
    statusVerificacao: 'VERIFIED',
    status: 'CONNECTED',
    qualidade: 'GREEN',
    plataforma: 'CLOUD_API',
    vazao: 'STANDARD',
    saude: 'AVAILABLE',
    limiteMensagens: 'TIER_250',
    sincronizadoEm: em(-24 * HORA),
    ...mudancas,
  };
}

function numeroGraph(metaNumeroId: string, numeroExibicao: string): NumeroGraph {
  return {
    metaNumeroId,
    numeroExibicao,
    nomeVerificado: 'Loja Exemplo',
    statusNome: 'APPROVED',
    statusVerificacao: 'VERIFIED',
    status: 'CONNECTED',
    qualidade: 'GREEN',
    plataforma: 'CLOUD_API',
    vazao: 'STANDARD',
    saude: 'AVAILABLE',
    limiteMensagens: 'TIER_1K',
  };
}

// ---------------------------------------------------------------------------------------------
// Falsos em memória
// ---------------------------------------------------------------------------------------------

/** Transação em memória com a profundidade visível (para provar o "depois do commit"). */
class TransacaoMemoria implements GerenciadorTransacao {
  profundidade = 0;
  private pendentes: { acao: () => void | Promise<void>; chave: string | undefined }[] = [];

  async emTransacao<T>(operacao: () => Promise<T>): Promise<T> {
    this.profundidade += 1;
    try {
      const resultado = await operacao();
      this.profundidade -= 1;
      if (this.profundidade === 0) {
        const acoes = this.pendentes;
        this.pendentes = [];
        for (const pendente of acoes) await pendente.acao();
      }
      return resultado;
    } catch (erro) {
      this.profundidade -= 1;
      if (this.profundidade === 0) this.pendentes = [];
      throw erro;
    }
  }

  aposConfirmar(acao: () => void | Promise<void>, chave?: string): void {
    if (this.profundidade === 0) {
      void acao();
      return;
    }
    const existente =
      chave === undefined ? undefined : this.pendentes.find((pendente) => pendente.chave === chave);
    if (existente !== undefined) {
      existente.acao = acao;
      return;
    }
    this.pendentes.push({ acao, chave });
  }
}

class LoggerFalso {
  contexto: string | null = null;
  readonly registros: { nivel: 'warn' | 'info'; dados: unknown; mensagem: string | undefined }[] =
    [];

  setContext(contexto: string): void {
    this.contexto = contexto;
  }

  warn(dados: unknown, mensagem?: string): void {
    this.registros.push({ nivel: 'warn', dados, mensagem });
  }

  info(dados: unknown, mensagem?: string): void {
    this.registros.push({ nivel: 'info', dados, mensagem });
  }

  mensagens(nivel: 'warn' | 'info'): (string | undefined)[] {
    return this.registros
      .filter((registro) => registro.nivel === nivel)
      .map((registro) => registro.mensagem);
  }
}

class WabasMemoria implements WabaMetaRepositorio {
  readonly linhas = new Map<string, WabaMeta>();
  /** WABAs com ativação em andamento, que a conexão não apaga. */
  readonly emAtivacao = new Set<string>();

  private achar(condicao: (waba: WabaMeta) => boolean): WabaMeta | null {
    const achada = [...this.linhas.values()].find(condicao);
    return achada === undefined ? null : { ...achada };
  }

  private filtrar(condicao: (waba: WabaMeta) => boolean): WabaMeta[] {
    return [...this.linhas.values()].filter(condicao).map((item) => ({ ...item }));
  }

  buscarPorId(id: string): Promise<WabaMeta | null> {
    return Promise.resolve(this.achar((item) => item.id === id));
  }

  buscarDaOrganizacao(organizacaoId: string, id: string): Promise<WabaMeta | null> {
    return Promise.resolve(
      this.achar((item) => item.id === id && item.organizacaoId === organizacaoId),
    );
  }

  buscarPorMetaId(organizacaoId: string, metaWabaId: string): Promise<WabaMeta | null> {
    return Promise.resolve(
      this.achar((item) => item.metaWabaId === metaWabaId && item.organizacaoId === organizacaoId),
    );
  }

  listarDaBm(bmId: string): Promise<WabaMeta[]> {
    return Promise.resolve(this.filtrar((item) => item.bmId === bmId));
  }

  listarDaOrganizacao(organizacaoId: string): Promise<WabaMeta[]> {
    return Promise.resolve(this.filtrar((item) => item.organizacaoId === organizacaoId));
  }

  listarPorMetaId(metaWabaId: string): Promise<WabaMeta[]> {
    return Promise.resolve(this.filtrar((item) => item.metaWabaId === metaWabaId));
  }

  salvar(item: WabaMeta): Promise<void> {
    this.linhas.set(item.id, { ...item });
    return Promise.resolve();
  }

  atualizar(id: string, campos: Partial<Omit<WabaMeta, 'id' | 'organizacaoId'>>): Promise<void> {
    this.linhas.set(id, { ...this.obter(id), ...campos });
    return Promise.resolve();
  }

  apagarDaBmExceto(bmId: string, metaWabaIds: readonly string[]): Promise<void> {
    for (const item of this.filtrar((waba) => waba.bmId === bmId)) {
      if (!metaWabaIds.includes(item.metaWabaId) && !this.emAtivacao.has(item.id)) {
        this.linhas.delete(item.id);
      }
    }
    return Promise.resolve();
  }

  obter(id: string): WabaMeta {
    const achada = this.linhas.get(id);
    if (achada === undefined) throw new Error(`sem waba ${id}`);
    return achada;
  }
}

class NumerosMemoria implements NumeroWabaRepositorio {
  readonly linhas = new Map<string, NumeroWaba>();

  constructor(private readonly wabas: WabasMemoria) {}

  listarDaWaba(wabaId: string): Promise<NumeroWaba[]> {
    return Promise.resolve(this.daWaba(wabaId).map((item) => ({ ...item })));
  }

  listarDasWabas(wabaIds: readonly string[]): Promise<NumeroWaba[]> {
    return Promise.resolve(
      [...this.linhas.values()]
        .filter((item) => wabaIds.includes(item.wabaId))
        .map((item) => ({ ...item })),
    );
  }

  substituirDaWaba(
    alvo: { id: string; organizacaoId: string },
    numeros: readonly NumeroSincronizado[],
    gerarId: () => string,
  ): Promise<void> {
    const vindos = new Set(numeros.map((item) => item.metaNumeroId));
    for (const local of this.daWaba(alvo.id)) {
      if (!vindos.has(local.metaNumeroId)) this.linhas.delete(local.id);
    }
    for (const lido of numeros) {
      const local = this.daWaba(alvo.id).find((item) => item.metaNumeroId === lido.metaNumeroId);
      const linha: NumeroWaba =
        local === undefined
          ? {
              id: gerarId(),
              organizacaoId: alvo.organizacaoId,
              wabaId: alvo.id,
              waacId: null,
              nomeSolicitado: null,
              decisaoNome: null,
              motivoRecusaNome: null,
              ...lido,
            }
          : { ...local, ...lido };
      this.linhas.set(linha.id, linha);
    }
    return Promise.resolve();
  }

  atualizar(id: string, campos: Partial<DadosNumeroWaba>): Promise<void> {
    const atual = this.linhas.get(id);
    if (atual === undefined) throw new Error(`sem numero ${id}`);
    this.linhas.set(id, { ...atual, ...campos });
    return Promise.resolve();
  }

  contarDaBm(bmId: string): Promise<number> {
    return Promise.resolve(
      [...this.linhas.values()].filter((item) => this.wabas.linhas.get(item.wabaId)?.bmId === bmId)
        .length,
    );
  }

  private daWaba(wabaId: string): NumeroWaba[] {
    return [...this.linhas.values()].filter((item) => item.wabaId === wabaId);
  }
}

class BmsMemoria implements BmMetaRepositorio {
  readonly linhas = new Map<string, BmMeta>();
  readonly marcas: { id: string; motivo: string; profundidade: number }[] = [];

  constructor(
    private readonly wabas: WabasMemoria,
    private readonly numeros: NumerosMemoria,
    private readonly transacao: TransacaoMemoria,
  ) {}

  private achar(condicao: (item: BmMeta) => boolean): BmMeta | null {
    const achada = [...this.linhas.values()].find(condicao);
    return achada === undefined ? null : { ...achada };
  }

  buscarPorId(id: string): Promise<BmMeta | null> {
    return Promise.resolve(this.achar((item) => item.id === id));
  }

  buscarDaOrganizacao(organizacaoId: string, id: string): Promise<BmMeta | null> {
    return Promise.resolve(
      this.achar((item) => item.id === id && item.organizacaoId === organizacaoId),
    );
  }

  buscarPorMetaId(organizacaoId: string, metaBmId: string): Promise<BmMeta | null> {
    return Promise.resolve(
      this.achar((item) => item.metaBmId === metaBmId && item.organizacaoId === organizacaoId),
    );
  }

  listarDaOrganizacao(organizacaoId: string): Promise<BmMeta[]> {
    return Promise.resolve(
      [...this.linhas.values()]
        .filter((item) => item.organizacaoId === organizacaoId)
        .map((item) => ({ ...item })),
    );
  }

  listarConectadas(): Promise<string[]> {
    return Promise.resolve(
      [...this.linhas.values()]
        .filter((item) => item.status === 'CONECTADA')
        .map((item) => item.id),
    );
  }

  salvar(item: BmMeta): Promise<void> {
    this.linhas.set(item.id, { ...item });
    return Promise.resolve();
  }

  atualizar(id: string, campos: Partial<Omit<BmMeta, 'id' | 'organizacaoId'>>): Promise<void> {
    this.linhas.set(id, { ...this.obter(id), ...campos });
    return Promise.resolve();
  }

  /** Cascata como a FK: WABAs da BM e números dessas WABAs. */
  apagar(id: string): Promise<void> {
    this.linhas.delete(id);
    for (const item of [...this.wabas.linhas.values()]) {
      if (item.bmId !== id) continue;
      this.wabas.linhas.delete(item.id);
      for (const local of [...this.numeros.linhas.values()]) {
        if (local.wabaId === item.id) this.numeros.linhas.delete(local.id);
      }
    }
    return Promise.resolve();
  }

  marcarExigeReautorizacao(id: string, motivo: string, agora: Date): Promise<boolean> {
    this.marcas.push({ id, motivo, profundidade: this.transacao.profundidade });
    const atual = this.linhas.get(id);
    if (atual?.status !== 'CONECTADA') return Promise.resolve(false);
    this.linhas.set(id, {
      ...atual,
      status: 'EXIGE_REAUTORIZACAO',
      motivoReautorizacao: motivo,
      atualizadoEm: agora,
    });
    return Promise.resolve(true);
  }

  obter(id: string): BmMeta {
    const achada = this.linhas.get(id);
    if (achada === undefined) throw new Error(`sem bm ${id}`);
    return achada;
  }
}

class AtivacoesMemoria implements AtivacaoWabaRepositorio {
  readonly linhas = new Map<string, PropsAtivacaoWaba>();
  readonly salvas: PropsAtivacaoWaba[] = [];
  ultimoFiltro: FiltroAtivacoes | null = null;
  ultimaVarredura: { antesDe: Date; limite: number } | null = null;

  constructor(
    private readonly wabas: WabasMemoria,
    private readonly numeros: NumerosMemoria,
  ) {}

  private copia(id: string): AtivacaoWaba | null {
    const props = this.linhas.get(id);
    return props === undefined ? null : AtivacaoWaba.reconstituir({ ...props });
  }

  criar(ativacao: AtivacaoWaba): Promise<void> {
    if (this.linhas.has(ativacao.id)) throw new Error('ativacao duplicada');
    this.linhas.set(ativacao.id, ativacao.paraProps());
    return Promise.resolve();
  }

  salvar(ativacao: AtivacaoWaba): Promise<void> {
    this.linhas.set(ativacao.id, ativacao.paraProps());
    this.salvas.push(ativacao.paraProps());
    return Promise.resolve();
  }

  bloquearPorId(id: string): Promise<AtivacaoWaba | null> {
    return Promise.resolve(this.copia(id));
  }

  buscarDaOrganizacao(organizacaoId: string, id: string): Promise<AtivacaoWaba | null> {
    const props = this.linhas.get(id);
    return Promise.resolve(props?.organizacaoId === organizacaoId ? this.copia(id) : null);
  }

  buscarPorPedido(pedidoId: string): Promise<AtivacaoWaba | null> {
    const props = [...this.linhas.values()].find((item) => item.pedidoId === pedidoId);
    return Promise.resolve(props === undefined ? null : this.copia(props.id));
  }

  listar(filtro: FiltroAtivacoes): Promise<{ itens: AtivacaoWaba[]; total: number }> {
    this.ultimoFiltro = filtro;
    const itens = [...this.linhas.values()].filter(
      (item) =>
        item.organizacaoId === filtro.organizacaoId &&
        (filtro.pedidoId === undefined || item.pedidoId === filtro.pedidoId) &&
        (filtro.status === undefined || item.status === filtro.status),
    );
    return Promise.resolve({
      itens: itens.map((item) => AtivacaoWaba.reconstituir({ ...item })),
      total: itens.length,
    });
  }

  listarParadas(antesDe: Date, limite: number): Promise<string[]> {
    this.ultimaVarredura = { antesDe, limite };
    return Promise.resolve(
      [...this.linhas.values()]
        .filter((item) => item.status === 'EM_ANDAMENTO' && item.atualizadoEm < antesDe)
        .slice(0, limite)
        .map((item) => item.id),
    );
  }

  contarEmAndamentoForaDosNumerosNaBm(bmId: string): Promise<number> {
    const daBm = new Set(
      [...this.numeros.linhas.values()]
        .filter((numero) => this.wabas.linhas.get(numero.wabaId)?.bmId === bmId)
        .map((numero) => numero.metaNumeroId),
    );
    return Promise.resolve(
      [...this.linhas.values()].filter(
        (item) =>
          item.status === 'EM_ANDAMENTO' &&
          item.wabaId !== null &&
          this.wabas.linhas.get(item.wabaId)?.bmId === bmId &&
          (item.metaNumeroId === null || !daBm.has(item.metaNumeroId)),
      ).length,
    );
  }

  contarEmAndamentoNaBm(bmId: string): Promise<number> {
    return Promise.resolve(
      [...this.linhas.values()].filter(
        (item) =>
          item.status === 'EM_ANDAMENTO' &&
          item.wabaId !== null &&
          this.wabas.linhas.get(item.wabaId)?.bmId === bmId,
      ).length,
    );
  }

  props(id: string = ATIVACAO_ID): PropsAtivacaoWaba {
    const props = this.linhas.get(id);
    if (props === undefined) throw new Error(`sem ativacao ${id}`);
    return props;
  }
}

type OperacaoGraph = keyof MetaGraphPorta;

/** Permissões do login; `null` é "todas", como a Meta informa sem `target_ids`. */
function permissoes(bms: string[] | null, wabas: string[] | null): TokenInspecionado['permissoes'] {
  return new Map([
    ['business_management', bms],
    ['whatsapp_business_management', wabas],
  ]);
}

function wabaGraph(id: string, mudancas: Partial<WabaGraph> = {}): WabaGraph {
  return {
    id,
    nome: `WABA ${id}`,
    saude: 'AVAILABLE',
    motivosSaude: [],
    limiteMensagens: null,
    ...mudancas,
  };
}

/** Graph API programável: erros em fila (consumidos um por chamada) ou fixos, e ganchos. */
class GraphFalso implements MetaGraphPorta {
  token = 'token-novo';
  bm: BmGraph = { id: META_BM, nome: 'BM Graph', limiteMensagens: 'TIER_10K' };
  waba: WabaGraph = {
    id: META_WABA,
    nome: 'WABA Graph',
    saude: 'AVAILABLE',
    motivosSaude: [],
    limiteMensagens: null,
  };
  numerosPorWaba = new Map<string, NumeroGraph[]>();
  metaNumeroId = 'num-1';
  readonly falhas: Partial<Record<OperacaoGraph, Error[]>> = {};
  readonly falhaFixa: Partial<Record<OperacaoGraph, Error>> = {};
  readonly antes: Partial<Record<OperacaoGraph, () => void>> = {};
  readonly chamadas: { operacao: OperacaoGraph; args: unknown[] }[] = [];

  chamadasDe(operacao: OperacaoGraph): unknown[][] {
    return this.chamadas.filter((item) => item.operacao === operacao).map((item) => item.args);
  }

  operacoes(): OperacaoGraph[] {
    return this.chamadas.map((item) => item.operacao);
  }

  private responder<T>(operacao: OperacaoGraph, args: unknown[], valor: () => T): Promise<T> {
    this.chamadas.push({ operacao, args });
    this.antes[operacao]?.();
    const proxima = this.falhas[operacao]?.shift();
    if (proxima !== undefined) return Promise.reject(proxima);
    const fixa = this.falhaFixa[operacao];
    if (fixa !== undefined) return Promise.reject(fixa);
    return Promise.resolve(valor());
  }

  inspecao: TokenInspecionado = {
    valido: true,
    expira: true,
    permissoes: permissoes(['meta-bm-2'], ['meta-waba-2']),
  };
  bmsDaConta: BmDaConta[] = [];
  /** Chave `<metaBmId>:<origem>`. */
  readonly wabasDaBm = new Map<string, WabaGraph[]>();
  /** Recusa só a leitura desta chave. */
  readonly recusaWabas = new Map<string, Error>();

  urlLogin(estado: string): string {
    this.chamadas.push({ operacao: 'urlLogin', args: [estado] });
    return `https://www.facebook.com/dialog/oauth?state=${estado}`;
  }

  inspecionarToken(token: string): Promise<TokenInspecionado> {
    return this.responder('inspecionarToken', [token], () => this.inspecao);
  }

  alongarToken(token: string): Promise<string> {
    return this.responder('alongarToken', [token], () => `${token}-longo`);
  }

  listarBms(token: string): Promise<BmDaConta[]> {
    return this.responder('listarBms', [token], () => this.bmsDaConta);
  }

  listarWabasDaBm(token: string, metaBmId: string, origem: OrigemWaba): Promise<WabaGraph[]> {
    const chave = `${metaBmId}:${origem}`;
    const recusa = this.recusaWabas.get(chave);
    if (recusa !== undefined) return Promise.reject(recusa);
    return this.responder(
      'listarWabasDaBm',
      [token, metaBmId, origem],
      () => this.wabasDaBm.get(chave) ?? [],
    );
  }

  trocarCodigoPorToken(codigo: string): Promise<string> {
    return this.responder('trocarCodigoPorToken', [codigo], () => this.token);
  }

  lerBm(token: string, metaBmId: string): Promise<BmGraph> {
    return this.responder('lerBm', [token, metaBmId], () => this.bm);
  }

  lerWaba(token: string, metaWabaId: string): Promise<WabaGraph> {
    return this.responder('lerWaba', [token, metaWabaId], () => this.waba);
  }

  assinarWebhooks(token: string, metaWabaId: string): Promise<void> {
    return this.responder('assinarWebhooks', [token, metaWabaId], () => undefined);
  }

  cancelarAssinaturaWebhooks(token: string, metaWabaId: string): Promise<void> {
    return this.responder('cancelarAssinaturaWebhooks', [token, metaWabaId], () => undefined);
  }

  listarNumeros(token: string, metaWabaId: string): Promise<NumeroGraph[]> {
    return this.responder(
      'listarNumeros',
      [token, metaWabaId],
      () => this.numerosPorWaba.get(metaWabaId) ?? [],
    );
  }

  adicionarNumero(
    token: string,
    metaWabaId: string,
    numeroCompleto: string,
    nomeExibicao: string,
  ): Promise<{ metaNumeroId: string }> {
    return this.responder(
      'adicionarNumero',
      [token, metaWabaId, numeroCompleto, nomeExibicao],
      () => ({
        metaNumeroId: this.metaNumeroId,
      }),
    );
  }

  pedirCodigo(token: string, metaNumeroId: string): Promise<void> {
    return this.responder('pedirCodigo', [token, metaNumeroId], () => undefined);
  }

  confirmarCodigo(token: string, metaNumeroId: string, digitos: string): Promise<void> {
    return this.responder('confirmarCodigo', [token, metaNumeroId, digitos], () => undefined);
  }

  registrarNumero(token: string, metaNumeroId: string, pin: string): Promise<void> {
    return this.responder('registrarNumero', [token, metaNumeroId, pin], () => undefined);
  }
}

class TentativasFalsas implements TentativaConexaoMetaPorta {
  readonly abertas = new Map<string, TentativaConexaoMeta>();
  readonly validades: number[] = [];

  criar(tentativa: TentativaConexaoMeta, validadeSegundos: number): Promise<string> {
    const estado = `estado-${String(this.abertas.size + 1)}`;
    this.abertas.set(estado, tentativa);
    this.validades.push(validadeSegundos);
    return Promise.resolve(estado);
  }

  consumir(estado: string): Promise<TentativaConexaoMeta | null> {
    const tentativa = this.abertas.get(estado) ?? null;
    this.abertas.delete(estado);
    return Promise.resolve(tentativa);
  }
}

class AgendadorFalso implements AgendadorMetaPorta {
  readonly sincronizacoes: string[] = [];
  readonly sincronizacoesDeAtivacao: { bmId: string; ativacaoId: string }[] = [];
  readonly avancos: { ativacaoId: string; etapa: string; atrasoMs: number | undefined }[] = [];
  readonly webhooks: { resumo: string; corpo: unknown }[] = [];
  erroWebhook: Error | null = null;

  sincronizarBm(bmId: string, ativacaoId?: string): Promise<void> {
    if (ativacaoId === undefined) this.sincronizacoes.push(bmId);
    else this.sincronizacoesDeAtivacao.push({ bmId, ativacaoId });
    return Promise.resolve();
  }

  avancarAtivacao(ativacaoId: string, etapa: string, atrasoMs?: number): Promise<void> {
    this.avancos.push({ ativacaoId, etapa, atrasoMs });
    return Promise.resolve();
  }

  processarWebhook(resumo: string, corpo: unknown): Promise<void> {
    if (this.erroWebhook !== null) return Promise.reject(this.erroWebhook);
    this.webhooks.push({ resumo, corpo });
    return Promise.resolve();
  }
}

class NotificadorFalso implements NotificadorMetaPorta {
  readonly reautorizacoes: {
    organizacaoId: string;
    bmId: string;
    nomeBm: string;
    chave: string;
  }[] = [];
  readonly concluidas: AvisoAtivacao[] = [];
  readonly falhas: AvisoAtivacao[] = [];

  reautorizacaoNecessaria(aviso: {
    organizacaoId: string;
    bmId: string;
    nomeBm: string;
    chave: string;
  }): Promise<void> {
    this.reautorizacoes.push(aviso);
    return Promise.resolve();
  }

  ativacaoConcluida(aviso: AvisoAtivacao): Promise<void> {
    this.concluidas.push(aviso);
    return Promise.resolve();
  }

  ativacaoFalhou(aviso: AvisoAtivacao): Promise<void> {
    this.falhas.push(aviso);
    return Promise.resolve();
  }
}

class PedidosFalsos implements PedidosConsultaPorta {
  readonly pedidos = new Map<string, PedidoConsultado>();

  consultar(pedidoId: string): Promise<PedidoConsultado> {
    const achado = this.pedidos.get(pedidoId);
    if (achado === undefined) return Promise.reject(new Error(`sem pedido ${pedidoId}`));
    return Promise.resolve({ ...achado });
  }

  definir(mudancas: Partial<PedidoConsultado>): void {
    const atual = this.pedidos.get(PEDIDO_ID);
    if (atual === undefined) throw new Error('sem pedido');
    this.pedidos.set(PEDIDO_ID, { ...atual, ...mudancas });
  }
}

class GeradorPinFalso implements GeradorPinPorta {
  private readonly fila = ['123456', '654321'];
  gerados = 0;

  gerar(): string {
    this.gerados += 1;
    return this.fila[(this.gerados - 1) % this.fila.length] ?? '000000';
  }
}

class TempoRealFalso implements PublicadorTempoReal {
  readonly publicados: { organizacaoId: string; evento: Omit<EventoTempoReal, 'id'> }[] = [];

  publicar(organizacaoId: string, evento: Omit<EventoTempoReal, 'id'>): Promise<void> {
    this.publicados.push({ organizacaoId, evento });
    return Promise.resolve();
  }
}

class DeduplicadorFalso implements DeduplicadorWebhookMetaPorta {
  readonly vistas = new Set<string>();
  readonly ttls: number[] = [];
  readonly esquecidas: string[] = [];

  marcarSeNova(resumo: string, ttlSegundos: number): Promise<boolean> {
    this.ttls.push(ttlSegundos);
    if (this.vistas.has(resumo)) return Promise.resolve(false);
    this.vistas.add(resumo);
    return Promise.resolve(true);
  }

  esquecer(resumo: string): Promise<void> {
    this.esquecidas.push(resumo);
    this.vistas.delete(resumo);
    return Promise.resolve();
  }
}

/** Assinatura válida é `sha256=valida`; o resumo é o próprio texto do corpo. */
class AssinaturaFalsa implements AssinaturaWebhookMetaPorta {
  confere(_corpoBruto: Uint8Array, cabecalho: string | undefined): boolean {
    return cabecalho === 'sha256=valida';
  }

  resumo(corpoBruto: Uint8Array): string {
    return `resumo:${Buffer.from(corpoBruto).toString('utf8')}`;
  }

  tokenConfere(recebido: string, esperado: string): boolean {
    return recebido === esperado;
  }
}

// ---------------------------------------------------------------------------------------------
// Kit
// ---------------------------------------------------------------------------------------------

function montar(mudancas: Partial<OpcoesMeta> = {}) {
  const opcoes = opcoesMeta(mudancas);
  const relogio = new RelogioFalso(AGORA);
  const geradorId = new GeradorIdSequencial();
  const transacao = new TransacaoMemoria();
  const cifrador = new CifradorFalso();
  const auditoria = new AuditoriaMemoria();
  const logger = new LoggerFalso();
  const wabas = new WabasMemoria();
  const numeros = new NumerosMemoria(wabas);
  const bms = new BmsMemoria(wabas, numeros, transacao);
  const ativacoes = new AtivacoesMemoria(wabas, numeros);
  const graph = new GraphFalso();
  const tentativas = new TentativasFalsas();
  const agendador = new AgendadorFalso();
  const notificador = new NotificadorFalso();
  const pedidos = new PedidosFalsos();
  const geradorPin = new GeradorPinFalso();
  const tempoReal = new TempoRealFalso();
  const deduplicador = new DeduplicadorFalso();
  const assinatura = new AssinaturaFalsa();

  bms.linhas.set(BM_ID, bm());
  wabas.linhas.set(WABA_ID, waba());
  pedidos.pedidos.set(PEDIDO_ID, {
    id: PEDIDO_ID,
    organizacaoId: ORG,
    usuarioId: USUARIO,
    status: 'AGUARDANDO_CODIGO',
    numeroTelefone: NUMERO,
    codigoRecebido: null,
    codigoRecebidoEm: null,
  });

  const marcar = new MarcarBmExigeReautorizacaoCasoDeUso(
    bms,
    notificador,
    transacao,
    relogio,
    como(logger),
  );
  return {
    opcoes,
    relogio,
    transacao,
    cifrador,
    auditoria,
    logger,
    wabas,
    numeros,
    bms,
    ativacoes,
    graph,
    tentativas,
    agendador,
    notificador,
    pedidos,
    geradorPin,
    tempoReal,
    deduplicador,
    marcar,
    avancar: new AvancarAtivacaoWabaCasoDeUso(
      opcoes,
      graph,
      ativacoes,
      wabas,
      bms,
      pedidos,
      agendador,
      notificador,
      geradorPin,
      cifrador,
      tempoReal,
      auditoria,
      transacao,
      relogio,
      marcar,
    ),
    iniciar: new IniciarConexaoMetaCasoDeUso(opcoes, graph, tentativas),
    conectar: new ConectarBmsCasoDeUso(
      opcoes,
      tentativas,
      graph,
      bms,
      wabas,
      agendador,
      cifrador,
      transacao,
      auditoria,
      geradorId,
      relogio,
    ),
    sincronizar: new SincronizarBmCasoDeUso(
      graph,
      bms,
      wabas,
      numeros,
      cifrador,
      transacao,
      geradorId,
      relogio,
      tempoReal,
      marcar,
    ),
    solicitar: new SolicitarSincronizacaoBmCasoDeUso(opcoes, bms, agendador, relogio),
    desconectar: new DesconectarBmCasoDeUso(
      opcoes,
      graph,
      bms,
      wabas,
      ativacoes,
      cifrador,
      transacao,
      auditoria,
      relogio,
      como(logger),
    ),
    preparar: new PrepararAtivacaoWabaCasoDeUso(
      opcoes,
      bms,
      wabas,
      numeros,
      ativacoes,
      auditoria,
      geradorId,
      relogio,
    ),
    sinalizar: new SinalizarAtivacaoPedidoCasoDeUso(ativacoes, agendador),
    varrer: new VarrerAtivacoesPendentesCasoDeUso(ativacoes, agendador, relogio),
    agendarSincronizacoes: new AgendarSincronizacoesCasoDeUso(bms, agendador),
    verPin: new VerPinAtivacaoCasoDeUso(opcoes, ativacoes, cifrador, auditoria),
    verificarWebhook: new VerificarWebhookMetaCasoDeUso(opcoes, assinatura),
    receberWebhook: new ReceberWebhookMetaCasoDeUso(
      opcoes,
      assinatura,
      deduplicador,
      agendador,
      como(logger),
    ),
    processarWebhook: new ProcessarWebhookMetaCasoDeUso(
      bms,
      wabas,
      numeros,
      relogio,
      marcar,
      como(logger),
    ),
    listarBms: new ListarBmsCasoDeUso(opcoes, bms),
    listarWabas: new ListarWabasCasoDeUso(opcoes, bms, wabas),
    listarNumeros: new ListarNumerosWabaCasoDeUso(opcoes, wabas, numeros),
    listarAtivacoes: new ListarAtivacoesWabaCasoDeUso(opcoes, ativacoes),
    obterAtivacao: new ObterAtivacaoWabaCasoDeUso(opcoes, ativacoes),
    obterBm: new ObterBmCasoDeUso(opcoes, bms, wabas),
    obterConfiguracao: new ObterConfiguracaoMetaCasoDeUso(opcoes),
  };
}

type Kit = ReturnType<typeof montar>;

/** Ativação criada há 1 h, gravada no repositório com as mudanças pedidas. */
function gravarAtivacao(kit: Kit, mudancas: Partial<PropsAtivacaoWaba> = {}): PropsAtivacaoWaba {
  const base = AtivacaoWaba.criar({
    id: ATIVACAO_ID,
    organizacaoId: ORG,
    pedidoId: PEDIDO_ID,
    wabaId: WABA_ID,
    metaWabaId: META_WABA,
    nomeExibicao: NomeExibicao.criar('Loja Exemplo'),
    usuarioId: USUARIO,
    agora: em(-HORA),
  });
  const props = { ...base.paraProps(), ...mudancas };
  kit.ativacoes.linhas.set(props.id, props);
  return props;
}

const NUMERO_ADICIONADO: Partial<PropsAtivacaoWaba> = {
  etapa: 'NUMERO_ADICIONADO',
  numeroTelefone: NUMERO,
  metaNumeroId: 'num-1',
  numeroAdicionadoEm: em(-50 * MINUTO),
};
const CODIGO_SOLICITADO: Partial<PropsAtivacaoWaba> = {
  ...NUMERO_ADICIONADO,
  etapa: 'CODIGO_SOLICITADO',
  codigoSolicitadoEm: em(-40 * MINUTO),
};
const CODIGO_RECEBIDO: Partial<PropsAtivacaoWaba> = {
  ...CODIGO_SOLICITADO,
  etapa: 'CODIGO_RECEBIDO',
  codigoRecebidoEm: em(-30 * MINUTO),
};
const CODIGO_CONFIRMADO: Partial<PropsAtivacaoWaba> = {
  ...CODIGO_RECEBIDO,
  etapa: 'CODIGO_CONFIRMADO',
  codigoConfirmadoEm: em(-20 * MINUTO),
};

const SSE_DO_PEDIDO = {
  organizacaoId: ORG,
  evento: { tipo: 'pedido.atualizado', dados: { id: PEDIDO_ID } },
};

const SSE_DA_BM = {
  organizacaoId: ORG,
  evento: { tipo: 'meta.bm_sincronizada', dados: { id: BM_ID } },
};

async function avancar(kit: Kit): Promise<string> {
  return kit.avancar.executar({ ativacaoId: ATIVACAO_ID });
}

async function avancarVezes(kit: Kit, vezes: number): Promise<string[]> {
  const resultados: string[] = [];
  for (let vez = 0; vez < vezes; vez += 1) {
    const resultado = await avancar(kit);
    resultados.push(resultado);
    // O job da repetição roda depois da espera agendada: o relógio anda junto.
    const atraso = kit.agendador.avancos.at(-1)?.atrasoMs;
    if (resultado === 'REPETIRA' && atraso !== undefined)
      kit.relogio.avancarSegundos(atraso / 1000);
  }
  return resultados;
}

let kit: Kit;

beforeEach(() => {
  kit = montar();
});

// ---------------------------------------------------------------------------------------------
// AvancarAtivacaoWaba
// ---------------------------------------------------------------------------------------------

describe('AvancarAtivacaoWabaCasoDeUso', () => {
  it('percorre adicionar, pedir código, confirmar (só dígitos) e registrar até CONCLUIDA', async () => {
    gravarAtivacao(kit);

    expect(await avancar(kit)).toBe('AVANCOU');
    expect(kit.graph.chamadasDe('adicionarNumero')).toEqual([
      [TOKEN, META_WABA, '5511988887777', 'Loja Exemplo'],
    ]);
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'NUMERO_ADICIONADO',
      numeroTelefone: NUMERO,
      metaNumeroId: 'num-1',
      numeroAdicionadoEm: AGORA,
      etapaEmExecucao: false,
      tentativasEtapa: 0,
    });

    kit.relogio.avancarSegundos(1);
    expect(await avancar(kit)).toBe('AVANCOU');
    expect(kit.graph.chamadasDe('pedirCodigo')).toEqual([[TOKEN, 'num-1']]);
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'CODIGO_SOLICITADO',
      codigoSolicitadoEm: em(1000),
    });

    // Sem código no pedido: espera, sem gravar nem publicar.
    kit.relogio.avancarSegundos(1);
    const salvasAntes = kit.ativacoes.salvas.length;
    expect(await avancar(kit)).toBe('AGUARDANDO');
    expect(kit.ativacoes.salvas).toHaveLength(salvasAntes);

    kit.pedidos.definir({
      status: 'CODIGO_RECEBIDO',
      codigoRecebido: '123-830',
      codigoRecebidoEm: em(2000),
    });
    kit.relogio.avancarSegundos(1);
    expect(await avancar(kit)).toBe('AVANCOU');
    expect(kit.graph.chamadasDe('confirmarCodigo')).toEqual([[TOKEN, 'num-1', '123830']]);
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'CODIGO_CONFIRMADO',
      codigoRecebidoEm: em(3000),
      codigoConfirmadoEm: em(3000),
    });

    // O PIN já está cifrado no banco quando o `register` é chamado.
    expect(kit.agendador.sincronizacoesDeAtivacao).toEqual([]);
    const noRegistro: { pinCifrado: string | null; emExecucao: boolean }[] = [];
    kit.graph.antes.registrarNumero = () => {
      const props = kit.ativacoes.props();
      noRegistro.push({ pinCifrado: props.pinCifrado, emExecucao: props.etapaEmExecucao });
    };
    kit.relogio.avancarSegundos(1);
    expect(await avancar(kit)).toBe('CONCLUIDA');
    expect(noRegistro).toEqual([
      { pinCifrado: 'cifrado(meta-pin:ativ-1)123456', emExecucao: true },
    ]);
    const [registro] = kit.graph.chamadasDe('registrarNumero');
    expect(registro).toEqual([TOKEN, 'num-1', '123456']);
    expect(registro?.[2]).toMatch(/^\d{6}$/);
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'REGISTRADO',
      status: 'CONCLUIDA',
      registradoEm: em(4000),
      pinCifrado: 'cifrado(meta-pin:ativ-1)123456',
      etapaEmExecucao: false,
    });

    expect(kit.agendador.avancos).toEqual([
      { ativacaoId: ATIVACAO_ID, etapa: 'NUMERO_ADICIONADO', atrasoMs: 0 },
      { ativacaoId: ATIVACAO_ID, etapa: 'CODIGO_SOLICITADO', atrasoMs: 0 },
      { ativacaoId: ATIVACAO_ID, etapa: 'CODIGO_CONFIRMADO', atrasoMs: 0 },
    ]);
    // O número registrado aparece na WABA sem "Sincronizar" (RF17a).
    expect(kit.agendador.sincronizacoesDeAtivacao).toEqual([
      { bmId: BM_ID, ativacaoId: ATIVACAO_ID },
    ]);
    // Adicionar 1, pedir 1, aguardar 0, receber+confirmar 2 (duas transações), registrar 1.
    expect(kit.tempoReal.publicados).toEqual(Array.from({ length: 5 }, () => SSE_DO_PEDIDO));
    expect(kit.auditoria.entradas).toEqual([
      {
        acao: 'meta.numero_registrado',
        atorTipo: 'SISTEMA',
        organizacaoId: ORG,
        recursoTipo: 'ativacao_waba',
        recursoId: ATIVACAO_ID,
        dados: { pedidoId: PEDIDO_ID, wabaId: WABA_ID, metaNumeroId: 'num-1' },
      },
    ]);
    expect(kit.notificador.concluidas).toEqual([
      {
        organizacaoId: ORG,
        ativacaoId: ATIVACAO_ID,
        pedidoId: PEDIDO_ID,
        usuarioId: USUARIO,
        mensagem: `O número ${NUMERO} foi ativado na WABA com o nome "Loja Exemplo".`,
      },
    ]);
    expect(kit.notificador.falhas).toEqual([]);
    expect(kit.geradorPin.gerados).toBe(1);
  });

  it('repetição do registro usa o PIN já gravado, sem gerar outro', async () => {
    gravarAtivacao(kit, { ...CODIGO_CONFIRMADO, pinCifrado: 'cifrado(meta-pin:ativ-1)999999' });
    expect(await avancar(kit)).toBe('CONCLUIDA');
    expect(kit.graph.chamadasDe('registrarNumero')).toEqual([[TOKEN, 'num-1', '999999']]);
    expect(kit.geradorPin.gerados).toBe(0);
  });

  it('transitória no registro repete com o mesmo PIN e conclui na tentativa seguinte', async () => {
    gravarAtivacao(kit, CODIGO_CONFIRMADO);
    kit.graph.falhas.registrarNumero = [falha(4)];
    expect(await avancarVezes(kit, 2)).toEqual(['REPETIRA', 'CONCLUIDA']);
    expect(kit.graph.chamadasDe('registrarNumero')).toEqual([
      [TOKEN, 'num-1', '123456'],
      [TOKEN, 'num-1', '123456'],
    ]);
    expect(kit.geradorPin.gerados).toBe(1);
    expect(kit.agendador.avancos).toEqual([
      { ativacaoId: ATIVACAO_ID, etapa: 'CODIGO_CONFIRMADO-t1', atrasoMs: 30_000 },
    ]);
  });

  it('transitória no registro para em 3 tentativas mesmo com 5 configuradas', async () => {
    gravarAtivacao(kit, CODIGO_CONFIRMADO);
    kit.graph.falhaFixa.registrarNumero = falha(4);
    expect(await avancarVezes(kit, 3)).toEqual(['REPETIRA', 'REPETIRA', 'FALHOU']);
    expect(kit.graph.chamadasDe('registrarNumero')).toHaveLength(3);
    expect(new Set(kit.graph.chamadasDe('registrarNumero').map((args) => args[2]))).toEqual(
      new Set(['123456']),
    );
    expect(kit.ativacoes.props()).toMatchObject({
      status: 'FALHOU',
      erroCodigo: 'META_INDISPONIVEL',
      erroMensagem: MENSAGENS_ATIVACAO.META_INDISPONIVEL,
      erroMetaCodigo: 4,
      tentativasEtapa: 3,
      falhouEm: em(90_000),
    });
    expect(kit.agendador.avancos.map((item) => [item.etapa, item.atrasoMs])).toEqual([
      ['CODIGO_CONFIRMADO-t1', 30_000],
      ['CODIGO_CONFIRMADO-t2', 60_000],
    ]);
    expect(kit.notificador.falhas).toEqual([
      expect.objectContaining({ mensagem: MENSAGENS_ATIVACAO.META_INDISPONIVEL }),
    ]);
  });

  it('transitória (código 4) repete com espera crescente até ativacaoTentativas e falha', async () => {
    gravarAtivacao(kit, NUMERO_ADICIONADO);
    kit.graph.falhaFixa.pedirCodigo = falha(4);
    expect(await avancarVezes(kit, 5)).toEqual([
      'REPETIRA',
      'REPETIRA',
      'REPETIRA',
      'REPETIRA',
      'FALHOU',
    ]);
    expect(kit.graph.chamadasDe('pedirCodigo')).toHaveLength(5);
    expect(kit.agendador.avancos.map((item) => [item.etapa, item.atrasoMs])).toEqual([
      ['NUMERO_ADICIONADO-t1', 30_000],
      ['NUMERO_ADICIONADO-t2', 60_000],
      ['NUMERO_ADICIONADO-t3', 120_000],
      ['NUMERO_ADICIONADO-t4', 240_000],
    ]);
    expect(kit.ativacoes.props()).toMatchObject({
      status: 'FALHOU',
      etapa: 'NUMERO_ADICIONADO',
      erroCodigo: 'META_INDISPONIVEL',
      erroMetaCodigo: 4,
    });
    // As repetições não mudam etapa nem status: só a falha final publica o SSE.
    expect(kit.tempoReal.publicados).toEqual([SSE_DO_PEDIDO]);
  });

  it('respeita ativacaoTentativas menor que 3 no registro e trata falha de rede como transitória', async () => {
    kit = montar({ ativacaoTentativas: 2 });
    gravarAtivacao(kit, CODIGO_CONFIRMADO);
    kit.graph.falhaFixa.registrarNumero = falha(null, null);
    expect(await avancarVezes(kit, 2)).toEqual(['REPETIRA', 'FALHOU']);
    expect(kit.ativacoes.props()).toMatchObject({
      erroCodigo: 'META_INDISPONIVEL',
      erroMetaCodigo: null,
    });
  });

  it('2388012 no adicionar: acha o número na listagem da WABA e segue', async () => {
    gravarAtivacao(kit);
    kit.graph.falhaFixa.adicionarNumero = falha(2388012);
    kit.graph.numerosPorWaba.set(META_WABA, [
      numeroGraph('num-outro', '+55 21 97777-0000'),
      numeroGraph('num-existente', '+55 11 98888-7777'),
    ]);
    expect(await avancar(kit)).toBe('AVANCOU');
    expect(kit.graph.chamadasDe('listarNumeros')).toEqual([[TOKEN, META_WABA]]);
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'NUMERO_ADICIONADO',
      metaNumeroId: 'num-existente',
    });
  });

  it('2388012 sem o número na listagem: FALHOU com META_NUMERO_RECUSADO', async () => {
    gravarAtivacao(kit);
    kit.graph.falhaFixa.adicionarNumero = falha(2388012);
    kit.graph.numerosPorWaba.set(META_WABA, [numeroGraph('num-outro', '+55 21 97777-0000')]);
    expect(await avancar(kit)).toBe('FALHOU');
    expect(kit.ativacoes.props()).toMatchObject({
      status: 'FALHOU',
      erroCodigo: 'META_NUMERO_RECUSADO',
      erroMetaCodigo: 2388012,
    });
    expect(kit.notificador.falhas).toEqual([
      {
        organizacaoId: ORG,
        ativacaoId: ATIVACAO_ID,
        pedidoId: PEDIDO_ID,
        usuarioId: USUARIO,
        mensagem: MENSAGENS_ATIVACAO.META_NUMERO_RECUSADO,
      },
    ]);
  });

  it('2388012 e a listagem falha de forma transitória: repete a etapa', async () => {
    gravarAtivacao(kit);
    kit.graph.falhaFixa.adicionarNumero = falha(2388012);
    kit.graph.falhaFixa.listarNumeros = falha(80007);
    expect(await avancar(kit)).toBe('REPETIRA');
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'AGUARDANDO_NUMERO',
      tentativasEtapa: 1,
      etapaEmExecucao: false,
    });
  });

  it('136024 no pedido de código pula direto para CODIGO_CONFIRMADO', async () => {
    gravarAtivacao(kit, NUMERO_ADICIONADO);
    kit.graph.falhaFixa.pedirCodigo = falha(136024);
    expect(await avancar(kit)).toBe('AVANCOU');
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'CODIGO_CONFIRMADO',
      codigoConfirmadoEm: AGORA,
      codigoSolicitadoEm: null,
    });
    expect(kit.agendador.avancos).toEqual([
      { ativacaoId: ATIVACAO_ID, etapa: 'CODIGO_CONFIRMADO', atrasoMs: 0 },
    ]);
    expect(kit.tempoReal.publicados).toEqual([SSE_DO_PEDIDO]);
  });

  it('erro de token (190) pausa a ativação e marca a BM só depois do commit', async () => {
    gravarAtivacao(kit, NUMERO_ADICIONADO);
    kit.graph.falhaFixa.pedirCodigo = falha(190);
    expect(await avancar(kit)).toBe('PARADA');
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'NUMERO_ADICIONADO',
      status: 'EM_ANDAMENTO',
      etapaEmExecucao: false,
    });
    // Profundidade 1: só a transação do próprio MarcarBmExigeReautorizacao.
    expect(kit.bms.marcas).toEqual([{ id: BM_ID, motivo: 'TOKEN_INVALIDO', profundidade: 1 }]);
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      status: 'EXIGE_REAUTORIZACAO',
      motivoReautorizacao: 'TOKEN_INVALIDO',
    });
    expect(kit.notificador.reautorizacoes).toHaveLength(1);
    expect(kit.tempoReal.publicados).toEqual([]);
    expect(kit.agendador.avancos).toEqual([]);

    // Com a BM parada, a próxima rodada não chama a Meta.
    expect(await avancar(kit)).toBe('PARADA');
    expect(kit.graph.chamadasDe('pedirCodigo')).toHaveLength(1);
  });

  it('permissão removida (200) fora do registro também pede reautorização', async () => {
    gravarAtivacao(kit);
    kit.graph.falhaFixa.adicionarNumero = falha(200);
    expect(await avancar(kit)).toBe('PARADA');
    expect(kit.bms.obter(BM_ID).motivoReautorizacao).toBe('PERMISSAO_REMOVIDA');
  });

  it.each<[string, Partial<PropsAtivacaoWaba>, OperacaoGraph, number, CodigoErroAtivacao]>([
    [
      'adicionar: número já no WhatsApp',
      {},
      'adicionarNumero',
      2494064,
      'META_NUMERO_JA_NO_WHATSAPP',
    ],
    ['pedir código: recusado', NUMERO_ADICIONADO, 'pedirCodigo', 100, 'META_NUMERO_RECUSADO'],
    ['confirmar: código recusado', CODIGO_RECEBIDO, 'confirmarCodigo', 100, 'META_CODIGO_RECUSADO'],
    ['registrar: recusado', CODIGO_CONFIRMADO, 'registrarNumero', 100, 'META_REGISTRO_RECUSADO'],
    [
      'registrar: 10 em 72 h',
      CODIGO_CONFIRMADO,
      'registrarNumero',
      133016,
      'META_LIMITE_REGISTROS',
    ],
    [
      'registrar: sem permissão',
      CODIGO_CONFIRMADO,
      'registrarNumero',
      200,
      'META_PERMISSAO_AUSENTE',
    ],
  ])(
    'erro permanente (%s) leva a FALHOU com mensagem simples',
    async (_nome, etapa, operacao, codigo, erroCodigo) => {
      gravarAtivacao(kit, etapa);
      kit.pedidos.definir({ codigoRecebido: '123830', codigoRecebidoEm: em(-30 * MINUTO) });
      kit.graph.falhaFixa[operacao] = falha(codigo);
      expect(await avancar(kit)).toBe('FALHOU');
      expect(kit.graph.chamadasDe(operacao)).toHaveLength(1);
      expect(kit.ativacoes.props()).toMatchObject({
        status: 'FALHOU',
        erroCodigo,
        erroMensagem: MENSAGENS_ATIVACAO[erroCodigo],
        erroMetaCodigo: codigo,
        falhouEm: AGORA,
        etapaEmExecucao: false,
      });
      expect(kit.notificador.falhas).toEqual([
        expect.objectContaining({ mensagem: MENSAGENS_ATIVACAO[erroCodigo] }),
      ]);
      expect(kit.tempoReal.publicados).toEqual([SSE_DO_PEDIDO]);
      expect(kit.bms.marcas).toEqual([]);
    },
  );

  it('recusa com motivo da Meta: a mensagem e o aviso trazem o motivo (ADR-023)', async () => {
    gravarAtivacao(kit);
    kit.graph.falhaFixa.adicionarNumero = new FalhaMeta(
      'teste',
      100,
      null,
      400,
      'Limite atingido.',
    );
    expect(await avancar(kit)).toBe('FALHOU');
    const mensagem =
      'A Meta não aceitou este número na sua WABA. Motivo informado pela Meta: Limite atingido.';
    expect(kit.ativacoes.props().erroMensagem).toBe(mensagem);
    expect(kit.notificador.falhas).toEqual([expect.objectContaining({ mensagem })]);
  });

  it('código só com letras falha sem chamar a Meta; código apagado aguarda', async () => {
    gravarAtivacao(kit, CODIGO_RECEBIDO);
    kit.pedidos.definir({ codigoRecebido: null });
    expect(await avancar(kit)).toBe('AGUARDANDO');

    kit.pedidos.definir({ codigoRecebido: 'abc' });
    expect(await avancar(kit)).toBe('FALHOU');
    expect(kit.ativacoes.props().erroCodigo).toBe('META_CODIGO_RECUSADO');
    expect(kit.graph.chamadas).toEqual([]);
  });

  it('código que chegou antes do pedido de código à Meta não vale: aguarda', async () => {
    gravarAtivacao(kit, CODIGO_SOLICITADO);
    kit.pedidos.definir({ codigoRecebido: '111111', codigoRecebidoEm: em(-45 * MINUTO) });
    expect(await avancar(kit)).toBe('AGUARDANDO');
    expect(kit.ativacoes.props().etapa).toBe('CODIGO_SOLICITADO');
  });

  it('pedido ainda sem número: aguarda sem gravar', async () => {
    gravarAtivacao(kit);
    kit.pedidos.definir({ status: 'CRIADO', numeroTelefone: null });
    expect(await avancar(kit)).toBe('AGUARDANDO');
    expect(kit.ativacoes.salvas).toEqual([]);
  });

  it('BM exigindo reautorização: PARADA na etapa, liberando execução abandonada', async () => {
    gravarAtivacao(kit, {
      ...NUMERO_ADICIONADO,
      etapaEmExecucao: true,
      atualizadoEm: em(-EXECUCAO_ABANDONADA_MS - 1),
    });
    kit.bms.linhas.set(BM_ID, bm({ status: 'EXIGE_REAUTORIZACAO' }));
    expect(await avancar(kit)).toBe('PARADA');
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'NUMERO_ADICIONADO',
      etapaEmExecucao: false,
      atualizadoEm: AGORA,
    });
    expect(kit.graph.chamadas).toEqual([]);
    expect(kit.tempoReal.publicados).toEqual([]);
  });

  it('WABA ou BM apagadas: PARADA', async () => {
    gravarAtivacao(kit, { wabaId: null });
    expect(await avancar(kit)).toBe('PARADA');

    gravarAtivacao(kit);
    kit.bms.linhas.delete(BM_ID);
    expect(await avancar(kit)).toBe('PARADA');
    expect(kit.graph.chamadas).toEqual([]);
  });

  it('ativação inexistente ou fora de EM_ANDAMENTO: IGNORADA', async () => {
    expect(await avancar(kit)).toBe('IGNORADA');
    gravarAtivacao(kit, { status: 'FALHOU' });
    expect(await avancar(kit)).toBe('IGNORADA');
    gravarAtivacao(kit, { status: 'CONCLUIDA', etapa: 'REGISTRADO' });
    expect(await avancar(kit)).toBe('IGNORADA');
    // Etapa final com status ainda em andamento: nada a fazer.
    gravarAtivacao(kit, { etapa: 'REGISTRADO' });
    expect(await avancar(kit)).toBe('IGNORADA');
    expect(kit.graph.chamadas).toEqual([]);
    expect(kit.ativacoes.salvas).toEqual([]);
  });

  it('etapa em execução recente: EM_EXECUCAO sem chamar a Meta', async () => {
    gravarAtivacao(kit, { etapaEmExecucao: true, atualizadoEm: em(-MINUTO) });
    expect(await avancar(kit)).toBe('EM_EXECUCAO');
    expect(kit.graph.chamadas).toEqual([]);
  });

  it('execução abandonada (mais de 2 min) é retomada', async () => {
    gravarAtivacao(kit, { etapaEmExecucao: true, atualizadoEm: em(-EXECUCAO_ABANDONADA_MS - 1) });
    expect(await avancar(kit)).toBe('AVANCOU');
    expect(kit.ativacoes.props().etapa).toBe('NUMERO_ADICIONADO');
  });

  it('execução abandonada esperando código: libera a etapa e aguarda, sem SSE', async () => {
    gravarAtivacao(kit, {
      ...CODIGO_SOLICITADO,
      etapaEmExecucao: true,
      atualizadoEm: em(-EXECUCAO_ABANDONADA_MS - 1),
    });
    expect(await avancar(kit)).toBe('AGUARDANDO');
    expect(kit.ativacoes.props()).toMatchObject({ etapaEmExecucao: false, atualizadoEm: AGORA });
    expect(kit.tempoReal.publicados).toEqual([]);
  });

  it('prazo máximo esgotado: FALHOU mesmo com a BM parada', async () => {
    gravarAtivacao(kit, { ...NUMERO_ADICIONADO, criadoEm: em(-25 * HORA) });
    kit.bms.linhas.set(BM_ID, bm({ status: 'EXIGE_REAUTORIZACAO' }));
    expect(await avancar(kit)).toBe('FALHOU');
    expect(kit.ativacoes.props()).toMatchObject({
      status: 'FALHOU',
      erroCodigo: 'META_ATIVACAO_PRAZO_ESGOTADO',
      erroMetaCodigo: null,
    });
    expect(kit.notificador.falhas).toEqual([
      expect.objectContaining({ mensagem: MENSAGENS_ATIVACAO.META_ATIVACAO_PRAZO_ESGOTADO }),
    ]);
    expect(kit.tempoReal.publicados).toEqual([SSE_DO_PEDIDO]);
    expect(kit.graph.chamadas).toEqual([]);
  });

  it.each(['EXPIRADO', 'CANCELADO'] as const)(
    'pedido %s sem código: FALHOU com META_ATIVACAO_PEDIDO_SEM_CODIGO',
    async (status) => {
      gravarAtivacao(kit, CODIGO_SOLICITADO);
      kit.pedidos.definir({ status });
      expect(await avancar(kit)).toBe('FALHOU');
      expect(kit.ativacoes.props()).toMatchObject({
        status: 'FALHOU',
        etapa: 'CODIGO_SOLICITADO',
        erroCodigo: 'META_ATIVACAO_PEDIDO_SEM_CODIGO',
      });
      expect(kit.notificador.falhas).toHaveLength(1);
      expect(kit.tempoReal.publicados).toEqual([SSE_DO_PEDIDO]);
      expect(kit.graph.chamadas).toEqual([]);
    },
  );

  it('número novo no pedido antes do código: reinicia e adiciona o número novo', async () => {
    gravarAtivacao(kit, CODIGO_SOLICITADO);
    kit.pedidos.definir({ numeroTelefone: '+5511977776666' });
    kit.graph.metaNumeroId = 'num-2';
    expect(await avancar(kit)).toBe('AVANCOU');
    expect(kit.graph.chamadasDe('adicionarNumero')).toEqual([
      [TOKEN, META_WABA, '5511977776666', 'Loja Exemplo'],
    ]);
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'NUMERO_ADICIONADO',
      numeroTelefone: '+5511977776666',
      metaNumeroId: 'num-2',
      codigoSolicitadoEm: null,
      numeroAdicionadoEm: AGORA,
    });
    // Volta a AGUARDANDO_NUMERO (preparo) e depois NUMERO_ADICIONADO (conclusão).
    expect(kit.tempoReal.publicados).toEqual([SSE_DO_PEDIDO, SSE_DO_PEDIDO]);
  });

  it('repetição antes da espera agendada: AGUARDANDO sem chamar a Meta (varredura respeita o backoff)', async () => {
    gravarAtivacao(kit, CODIGO_CONFIRMADO);
    kit.graph.falhas.registrarNumero = [falha(4)];
    expect(await avancar(kit)).toBe('REPETIRA');
    expect(await avancar(kit)).toBe('AGUARDANDO');
    kit.relogio.avancarSegundos(28);
    expect(await avancar(kit)).toBe('AGUARDANDO');
    expect(kit.graph.chamadasDe('registrarNumero')).toHaveLength(1);
    // Dentro da folga de 1 s o job atrasado já pode rodar.
    kit.relogio.avancarSegundos(1.5);
    expect(await avancar(kit)).toBe('CONCLUIDA');
    expect(kit.graph.chamadasDe('registrarNumero')).toHaveLength(2);
  });

  it('código solicitado vale desde o início da chamada request_code', async () => {
    gravarAtivacao(kit, NUMERO_ADICIONADO);
    kit.graph.antes.pedirCodigo = () => {
      kit.relogio.avancarSegundos(10);
    };
    expect(await avancar(kit)).toBe('AVANCOU');
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'CODIGO_SOLICITADO',
      codigoSolicitadoEm: AGORA,
    });
  });

  it('etapa trocada durante a chamada à Meta (job velho): IGNORADA na conclusão', async () => {
    gravarAtivacao(kit, NUMERO_ADICIONADO);
    kit.graph.antes.pedirCodigo = () => {
      kit.ativacoes.linhas.set(ATIVACAO_ID, {
        ...kit.ativacoes.props(),
        ...CODIGO_CONFIRMADO,
        etapaEmExecucao: false,
      });
    };
    expect(await avancar(kit)).toBe('IGNORADA');
    expect(kit.ativacoes.props()).toMatchObject({ etapa: 'CODIGO_CONFIRMADO' });
    expect(kit.agendador.avancos).toEqual([]);
  });

  it('ativação encerrada durante a chamada à Meta: IGNORADA na conclusão', async () => {
    gravarAtivacao(kit);
    kit.graph.antes.adicionarNumero = () => {
      kit.ativacoes.linhas.set(ATIVACAO_ID, { ...kit.ativacoes.props(), status: 'FALHOU' });
    };
    expect(await avancar(kit)).toBe('IGNORADA');
    expect(kit.ativacoes.props()).toMatchObject({ status: 'FALHOU', etapa: 'AGUARDANDO_NUMERO' });
    expect(kit.agendador.avancos).toEqual([]);
  });

  it('erro que não é da Meta sobe e deixa a etapa em execução para a varredura', async () => {
    gravarAtivacao(kit);
    kit.graph.falhaFixa.adicionarNumero = new Error('rede caiu');
    await expect(avancar(kit)).rejects.toThrow('rede caiu');
    expect(kit.ativacoes.props()).toMatchObject({
      etapa: 'AGUARDANDO_NUMERO',
      etapaEmExecucao: true,
    });

    gravarAtivacao(kit, NUMERO_ADICIONADO);
    kit.graph.falhaFixa.pedirCodigo = new Error('rede caiu de novo');
    await expect(avancar(kit)).rejects.toThrow('rede caiu de novo');
  });

  it('etapa sem o id do número na Meta é erro de programação', async () => {
    gravarAtivacao(kit, { ...NUMERO_ADICIONADO, metaNumeroId: null });
    await expect(avancar(kit)).rejects.toThrow('etapa sem o id do numero na Meta');
    expect(kit.graph.chamadas).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Conexão, sincronização, desconexão e reautorização
// ---------------------------------------------------------------------------------------------

function entradaConexao(mudancas: Partial<EntradaConectarBms> = {}): EntradaConectarBms {
  return {
    organizacaoId: ORG,
    usuarioId: USUARIO,
    codigo: 'code-1',
    estado: 'estado-1',
    ip: '10.0.0.1',
    rastreio: 'req-1',
    ...mudancas,
  };
}

/** Nada gravado além da BM e da WABA que o kit já traz. */
function esperarNadaGravado(): void {
  expect([...kit.bms.linhas.values()]).toEqual([bm()]);
  expect([...kit.wabas.linhas.values()]).toEqual([waba()]);
  expect(kit.auditoria.entradas).toEqual([]);
  expect(kit.agendador.sincronizacoes).toEqual([]);
}

describe('IniciarConexaoMetaCasoDeUso', () => {
  it('guarda quem começou, por 10 minutos, e devolve a URL com o state', async () => {
    expect(await kit.iniciar.executar({ organizacaoId: ORG, usuarioId: USUARIO })).toEqual({
      url: 'https://www.facebook.com/dialog/oauth?state=estado-1',
    });
    expect(kit.tentativas.abertas.get('estado-1')).toEqual({
      organizacaoId: ORG,
      usuarioId: USUARIO,
    });
    expect(kit.tentativas.validades).toEqual([VALIDADE_CONEXAO_META_SEGUNDOS]);
    expect(VALIDADE_CONEXAO_META_SEGUNDOS).toBe(600);
  });

  it('integração desativada: META_INTEGRACAO_DESATIVADA sem guardar nada', async () => {
    kit = montar({ habilitado: false });
    await expect(
      kit.iniciar.executar({ organizacaoId: ORG, usuarioId: USUARIO }),
    ).rejects.toMatchObject({ codigo: 'META_INTEGRACAO_DESATIVADA' });
    expect(kit.tentativas.abertas.size).toBe(0);
  });
});

describe('ConectarBmsCasoDeUso', () => {
  beforeEach(() => {
    kit.tentativas.abertas.set('estado-1', { organizacaoId: ORG, usuarioId: USUARIO });
    kit.graph.wabasDaBm.set('meta-bm-2:PROPRIA', [
      wabaGraph('meta-waba-2', { nome: 'WABA Nova', limiteMensagens: 'TIER_1K' }),
    ]);
  });

  it('BM nova: troca, confere e alonga o token, lê as contas, cifra e audita', async () => {
    const resultado = await kit.conectar.executar(entradaConexao());
    const bmId = idGerado(1);
    const wabaId = idGerado(2);
    const token = 'token-novo-longo';

    expect(kit.graph.chamadas).toEqual([
      { operacao: 'trocarCodigoPorToken', args: ['code-1'] },
      { operacao: 'inspecionarToken', args: ['token-novo'] },
      { operacao: 'alongarToken', args: ['token-novo'] },
      { operacao: 'lerBm', args: [token, 'meta-bm-2'] },
      { operacao: 'listarWabasDaBm', args: [token, 'meta-bm-2', 'PROPRIA'] },
      { operacao: 'listarWabasDaBm', args: [token, 'meta-bm-2', 'CLIENTE'] },
    ]);
    expect(resultado.contasIgnoradas).toBe(0);
    expect(resultado.conexoes).toHaveLength(1);
    expect(resultado.conexoes[0]).toMatchObject({
      reautorizada: false,
      contasLidas: true,
      bm: { id: bmId, metaBmId: 'meta-bm-2', nome: 'BM Graph', status: 'CONECTADA' },
      wabas: [
        {
          id: wabaId,
          bmId,
          metaWabaId: 'meta-waba-2',
          nome: 'WABA Nova',
          limiteMensagens: 'TIER_1K',
          situacaoConta: 'NORMAL',
          disponivelParaAtivacao: true,
        },
      ],
    });
    const gravada = kit.bms.obter(bmId);
    expect(gravada).toMatchObject({
      organizacaoId: ORG,
      conectadaPorUsuarioId: USUARIO,
      conectadaEm: AGORA,
      sincronizacaoSolicitadaEm: AGORA,
      reautorizadaEm: null,
    });
    expect(gravada.tokenCifrado).not.toBe(token);
    expect(kit.cifrador.decifrar(gravada.tokenCifrado, `meta-token:${bmId}`)).toBe(token);
    expect(() => kit.cifrador.decifrar(gravada.tokenCifrado, 'meta-token:outra')).toThrow();
    expect(kit.wabas.obter(wabaId)).toMatchObject({ webhooksAssinadosEm: null, criadoEm: AGORA });
    expect(kit.auditoria.entradas).toEqual([
      {
        acao: 'meta.bm_conectada',
        atorTipo: 'USUARIO',
        atorId: USUARIO,
        organizacaoId: ORG,
        recursoTipo: 'meta_bm',
        recursoId: bmId,
        ip: '10.0.0.1',
        rastreio: 'req-1',
        dados: { metaBmId: 'meta-bm-2', metaWabaIds: ['meta-waba-2'] },
      },
    ]);
    expect(kit.agendador.sincronizacoes).toEqual([bmId]);
  });

  it('várias BMs: cada uma com o seu token cifrado; BM sem conta também é gravada', async () => {
    kit.graph.inspecao = {
      valido: true,
      expira: false,
      permissoes: permissoes(['meta-bm-2', 'meta-bm-3'], ['meta-waba-2', 'meta-waba-fora']),
    };
    const resultado = await kit.conectar.executar(entradaConexao());

    // Token que não vence não é trocado.
    expect(kit.graph.chamadasDe('alongarToken')).toEqual([]);
    expect(resultado.conexoes.map((item) => [item.bm.metaBmId, item.wabas.length])).toEqual([
      ['meta-bm-2', 1],
      ['meta-bm-3', 0],
    ]);
    // `meta-waba-fora` foi marcada, mas a BM dela não.
    expect(resultado.contasIgnoradas).toBe(1);
    expect(kit.agendador.sincronizacoes).toHaveLength(2);
    for (const { bm: conectada } of resultado.conexoes) {
      const { tokenCifrado } = kit.bms.obter(conectada.id);
      expect(kit.cifrador.decifrar(tokenCifrado, `meta-token:${conectada.id}`)).toBe('token-novo');
    }
  });

  it('"todas" na Meta: BMs do usuário, com o nome já lido, e nenhuma conta filtrada', async () => {
    kit.graph.inspecao = { valido: true, expira: true, permissoes: permissoes(null, null) };
    kit.graph.bmsDaConta = [{ id: 'meta-bm-2', nome: 'Da lista' }];
    const resultado = await kit.conectar.executar(entradaConexao());
    expect(kit.graph.chamadasDe('listarBms')).toEqual([['token-novo-longo']]);
    expect(kit.graph.chamadasDe('lerBm')).toEqual([]);
    expect(resultado.conexoes[0]?.bm.nome).toBe('Da lista');
    expect(resultado.conexoes[0]?.wabas).toHaveLength(1);
    expect(resultado.contasIgnoradas).toBe(0);
  });

  it('conta de cliente entra; a mesma conta em duas BMs fica com a dona', async () => {
    kit.graph.inspecao = {
      valido: true,
      expira: true,
      permissoes: permissoes(['meta-bm-3', 'meta-bm-2'], null),
    };
    kit.graph.wabasDaBm.set('meta-bm-3:CLIENTE', [
      wabaGraph('meta-waba-2'),
      wabaGraph('meta-waba-cliente'),
    ]);
    const { conexoes } = await kit.conectar.executar(entradaConexao());
    expect(
      conexoes.map((item) => [item.bm.metaBmId, item.wabas.map((conta) => conta.metaWabaId)]),
    ).toEqual([
      ['meta-bm-3', ['meta-waba-cliente']],
      ['meta-bm-2', ['meta-waba-2']],
    ]);
  });

  it('BM já conectada: troca o token, volta a CONECTADA e substitui as contas', async () => {
    kit.bms.linhas.set(
      BM_ID,
      bm({
        status: 'EXIGE_REAUTORIZACAO',
        motivoReautorizacao: 'TOKEN_INVALIDO',
        limiteMensagens: 'TIER_1K',
      }),
    );
    kit.wabas.linhas.set(WABA_ID, waba({ situacaoConta: 'RESTRITA' }));
    kit.wabas.linhas.set('waba-velha', waba({ id: 'waba-velha', metaWabaId: 'meta-velha' }));
    kit.wabas.linhas.set('waba-ativa', waba({ id: 'waba-ativa', metaWabaId: 'meta-ativa' }));
    kit.wabas.emAtivacao.add('waba-ativa');
    kit.graph.inspecao = {
      valido: true,
      expira: true,
      permissoes: permissoes([META_BM], [META_WABA]),
    };
    kit.graph.wabasDaBm.set(`${META_BM}:PROPRIA`, [
      wabaGraph(META_WABA, { nome: 'WABA Graph' }),
      wabaGraph('meta-velha'),
    ]);
    const entrada: EntradaConectarBms = {
      organizacaoId: ORG,
      usuarioId: USUARIO,
      codigo: 'code-2',
      estado: 'estado-1',
    };
    const { conexoes } = await kit.conectar.executar(entrada);

    expect(conexoes[0]?.reautorizada).toBe(true);
    expect(kit.bms.linhas.size).toBe(1);
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      status: 'CONECTADA',
      motivoReautorizacao: null,
      reautorizadaEm: AGORA,
      conectadaEm: em(-24 * HORA),
      nome: 'BM Graph',
      limiteMensagens: 'TIER_1K',
      tokenCifrado: `cifrado(meta-token:${BM_ID})token-novo-longo`,
    });
    // A desmarcada sai; a que tem ativação em andamento fica.
    expect([...kit.wabas.linhas.keys()].sort()).toEqual([WABA_ID, 'waba-ativa']);
    expect(kit.wabas.obter(WABA_ID)).toMatchObject({
      situacaoConta: 'RESTRITA',
      nome: 'WABA Graph',
      webhooksAssinadosEm: null,
    });
    const [auditoria] = kit.auditoria.entradas;
    expect(auditoria).toMatchObject({ acao: 'meta.bm_reautorizada', recursoId: BM_ID });
    expect(auditoria).not.toHaveProperty('ip');
    expect(auditoria).not.toHaveProperty('rastreio');
    expect(kit.agendador.sincronizacoes).toEqual([BM_ID]);
  });

  it('Meta recusa o nome e as contas da BM: conecta, mantém o que havia e avisa', async () => {
    kit.graph.inspecao = {
      valido: true,
      expira: true,
      permissoes: permissoes([META_BM], [META_WABA]),
    };
    kit.graph.falhaFixa.lerBm = falha(200);
    kit.graph.recusaWabas.set(`${META_BM}:PROPRIA`, falha(100));
    const { conexoes } = await kit.conectar.executar(entradaConexao());
    expect(conexoes[0]).toMatchObject({ contasLidas: false, bm: { nome: 'BM Loja' } });
    expect(conexoes[0]?.wabas.map((conta) => conta.id)).toEqual([WABA_ID]);
  });

  it.each([
    ['inexistente ou vencido', 'estado-x', {}],
    ['de outro usuário', 'estado-1', { usuarioId: 'usuario-2' }],
    ['de outra organização', 'estado-1', { organizacaoId: OUTRA_ORG }],
  ])('state %s: META_CONEXAO_EXPIRADA sem chamar a Meta', async (_nome, estado, mudancas) => {
    await expect(
      kit.conectar.executar(entradaConexao({ estado, ...mudancas })),
    ).rejects.toMatchObject({ codigo: 'META_CONEXAO_EXPIRADA', tipo: 'REGRA_NEGOCIO' });
    expect(kit.graph.chamadas).toEqual([]);
    esperarNadaGravado();
  });

  it('o state vale uma vez só', async () => {
    await kit.conectar.executar(entradaConexao());
    await expect(kit.conectar.executar(entradaConexao())).rejects.toMatchObject({
      codigo: 'META_CONEXAO_EXPIRADA',
    });
  });

  it.each<OperacaoGraph>(['trocarCodigoPorToken', 'inspecionarToken', 'alongarToken'])(
    'recusa em %s: META_CODIGO_INVALIDO sem gravar',
    async (operacao) => {
      kit.graph.falhaFixa[operacao] = falha(100);
      await expect(kit.conectar.executar(entradaConexao())).rejects.toMatchObject({
        codigo: 'META_CODIGO_INVALIDO',
      });
      esperarNadaGravado();
    },
  );

  it('token inválido ou de outro app: META_CODIGO_INVALIDO', async () => {
    kit.graph.inspecao = { ...kit.graph.inspecao, valido: false };
    await expect(kit.conectar.executar(entradaConexao())).rejects.toMatchObject({
      codigo: 'META_CODIGO_INVALIDO',
    });
    esperarNadaGravado();
  });

  it.each(['business_management', 'whatsapp_business_management'])(
    'sem %s: META_PERMISSAO_NAO_CONCEDIDA',
    async (permissao) => {
      const concedidas = new Map(permissoes(['meta-bm-2'], ['meta-waba-2']));
      concedidas.delete(permissao);
      kit.graph.inspecao = { valido: true, expira: true, permissoes: concedidas };
      await expect(kit.conectar.executar(entradaConexao())).rejects.toMatchObject({
        codigo: 'META_PERMISSAO_NAO_CONCEDIDA',
      });
      esperarNadaGravado();
    },
  );

  it('nenhuma BM: META_NENHUMA_BM; acima do teto: META_BMS_DEMAIS', async () => {
    kit.graph.inspecao = { valido: true, expira: true, permissoes: permissoes([], null) };
    await expect(kit.conectar.executar(entradaConexao())).rejects.toMatchObject({
      codigo: 'META_NENHUMA_BM',
    });
    const demais = Array.from({ length: MAXIMO_BMS_POR_CONEXAO + 1 }, (_, i) => `b${String(i)}`);
    kit.graph.inspecao = { valido: true, expira: true, permissoes: permissoes(demais, null) };
    kit.tentativas.abertas.set('estado-1', { organizacaoId: ORG, usuarioId: USUARIO });
    await expect(kit.conectar.executar(entradaConexao())).rejects.toMatchObject({
      codigo: 'META_BMS_DEMAIS',
      contexto: { limite: MAXIMO_BMS_POR_CONEXAO },
    });
    esperarNadaGravado();
  });

  it.each<[OperacaoGraph, string]>([
    ['trocarCodigoPorToken', 'trocar-codigo'],
    ['inspecionarToken', 'conferir-token'],
    ['lerBm', 'ler-bm'],
    ['listarWabasDaBm', 'listar-wabas'],
  ])('Meta indisponível em %s: 503 sem gravar', async (operacao, rotulo) => {
    kit.graph.falhaFixa[operacao] = falha(null, null);
    await expect(kit.conectar.executar(entradaConexao())).rejects.toMatchObject({
      codigo: 'META_INDISPONIVEL',
      tipo: 'INDISPONIVEL',
      contexto: { operacao: rotulo },
    });
    esperarNadaGravado();
  });

  it('erro que não é da Meta sobe sem tradução', async () => {
    kit.graph.falhaFixa.lerBm = new Error('boom');
    await expect(kit.conectar.executar(entradaConexao())).rejects.toThrow('boom');
  });

  it('integração desativada: META_INTEGRACAO_DESATIVADA sem chamar a Meta', async () => {
    kit = montar({ habilitado: false });
    await expect(kit.conectar.executar(entradaConexao())).rejects.toMatchObject({
      codigo: 'META_INTEGRACAO_DESATIVADA',
    });
    expect(kit.graph.chamadas).toEqual([]);
  });
});

describe('SincronizarBmCasoDeUso', () => {
  beforeEach(() => {
    kit.bms.linhas.set(
      BM_ID,
      bm({ sincronizacaoSolicitadaEm: em(-MINUTO), erroSincronizacao: 'x' }),
    );
    kit.wabas.linhas.set('waba-2', waba({ id: 'waba-2', metaWabaId: 'meta-waba-2' }));
    kit.numeros.linhas.set('num-local-1', numero({ nomeSolicitado: 'Loja Nova' }));
    kit.numeros.linhas.set(
      'num-local-velho',
      numero({
        id: 'num-local-velho',
        metaNumeroId: 'meta-num-velho',
        numeroExibicao: '+55 11 90000-0000',
      }),
    );
  });

  it('grava BM, WABAs e números lidos da Meta; número ausente na Meta é apagado', async () => {
    kit.graph.numerosPorWaba.set(META_WABA, [
      numeroGraph('meta-num-1', '+55 11 98888-7777'),
      numeroGraph('meta-num-2', '+55 11 95555-4444'),
    ]);
    expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');

    expect(kit.graph.chamadas).toEqual([
      { operacao: 'lerBm', args: [TOKEN, META_BM] },
      { operacao: 'inspecionarToken', args: [TOKEN] },
      { operacao: 'listarWabasDaBm', args: [TOKEN, META_BM, 'PROPRIA'] },
      { operacao: 'listarWabasDaBm', args: [TOKEN, META_BM, 'CLIENTE'] },
      { operacao: 'lerWaba', args: [TOKEN, META_WABA] },
      { operacao: 'listarNumeros', args: [TOKEN, META_WABA] },
      { operacao: 'lerWaba', args: [TOKEN, 'meta-waba-2'] },
      { operacao: 'listarNumeros', args: [TOKEN, 'meta-waba-2'] },
    ]);
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      nome: 'BM Graph',
      limiteMensagens: 'TIER_10K',
      ultimaSincronizacaoEm: AGORA,
      sincronizacaoSolicitadaEm: null,
      erroSincronizacao: null,
      atualizadoEm: AGORA,
    });
    expect(kit.wabas.obter(WABA_ID)).toMatchObject({
      nome: 'WABA Graph',
      saude: 'AVAILABLE',
      sincronizadaEm: AGORA,
    });
    expect(kit.wabas.obter('waba-2').sincronizadaEm).toEqual(AGORA);
    const numeros = [...kit.numeros.linhas.values()];
    expect(numeros.map((item) => item.metaNumeroId).sort()).toEqual(['meta-num-1', 'meta-num-2']);
    expect(kit.numeros.linhas.get('num-local-1')).toMatchObject({
      limiteMensagens: 'TIER_1K',
      sincronizadoEm: AGORA,
      nomeSolicitado: 'Loja Nova',
    });
    expect(numeros.find((item) => item.metaNumeroId === 'meta-num-2')).toMatchObject({
      id: idGerado(1),
      organizacaoId: ORG,
      wabaId: WABA_ID,
      sincronizadoEm: AGORA,
    });
  });

  describe('aviso ao app (RF07b)', () => {
    it('avisa depois de gravar a BM', async () => {
      const publicar = jest.spyOn(kit.tempoReal, 'publicar').mockImplementation(() => {
        expect(kit.bms.obter(BM_ID).ultimaSincronizacaoEm).toEqual(AGORA);
        return Promise.resolve();
      });
      await kit.sincronizar.executar({ bmId: BM_ID });
      expect(publicar.mock.calls).toEqual([[SSE_DA_BM.organizacaoId, SSE_DA_BM.evento]]);
    });

    it('avisa também no erro de token e na recusa da Meta', async () => {
      kit.graph.falhaFixa.listarNumeros = falha(null, null);
      await expect(kit.sincronizar.executar({ bmId: BM_ID })).rejects.toBeInstanceOf(FalhaMeta);
      expect(kit.tempoReal.publicados).toEqual([SSE_DA_BM]);

      kit.graph.falhaFixa.lerBm = falha(190);
      expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('REAUTORIZACAO');
      expect(kit.tempoReal.publicados).toEqual([SSE_DA_BM, SSE_DA_BM]);
    });

    it('BM ignorada não gera aviso', async () => {
      await kit.sincronizar.executar({ bmId: 'bm-x' });
      expect(kit.tempoReal.publicados).toEqual([]);
    });
  });

  it('assina os webhooks só da WABA que ainda não os tem', async () => {
    const antes = em(-HORA);
    kit.wabas.linhas.set(WABA_ID, waba({ webhooksAssinadosEm: antes }));
    kit.wabas.linhas.set(
      'waba-2',
      waba({ id: 'waba-2', metaWabaId: 'meta-waba-2', webhooksAssinadosEm: null }),
    );
    expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
    expect(kit.graph.chamadasDe('assinarWebhooks')).toEqual([[TOKEN, 'meta-waba-2']]);
    expect(kit.wabas.obter(WABA_ID).webhooksAssinadosEm).toEqual(antes);
    expect(kit.wabas.obter('waba-2').webhooksAssinadosEm).toEqual(AGORA);
  });

  it('assinatura recusada: sincroniza mesmo assim e tenta na próxima', async () => {
    kit.wabas.linhas.set(WABA_ID, waba({ webhooksAssinadosEm: null }));
    kit.graph.falhaFixa.assinarWebhooks = falha(200);
    expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
    expect(kit.wabas.obter(WABA_ID)).toMatchObject({
      webhooksAssinadosEm: null,
      sincronizadaEm: AGORA,
    });
  });

  describe('WABAs novas da BM (RF07a)', () => {
    const novas = (): WabaMeta[] =>
      [...kit.wabas.linhas.values()].filter((item) => item.metaWabaId.startsWith('nova-'));

    beforeEach(() => {
      kit.graph.inspecao = {
        valido: true,
        expira: true,
        permissoes: permissoes([META_BM], [META_WABA, 'meta-waba-2', 'nova-1', 'nova-2']),
      };
      kit.graph.wabasDaBm.set(`${META_BM}:PROPRIA`, [wabaGraph(META_WABA), wabaGraph('nova-1')]);
      kit.graph.wabasDaBm.set(`${META_BM}:CLIENTE`, [wabaGraph('nova-2'), wabaGraph('nova-3')]);
    });

    it('grava e sincroniza na mesma execução só as permitidas que faltam', async () => {
      kit.graph.numerosPorWaba.set('nova-1', [numeroGraph('num-novo', '+55 11 97777-0000')]);
      expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
      expect(novas().map((item) => item.metaWabaId)).toEqual(['nova-1', 'nova-2']);
      expect(novas()[0]).toMatchObject({
        bmId: BM_ID,
        organizacaoId: ORG,
        situacaoConta: 'NORMAL',
        sincronizadaEm: AGORA,
        webhooksAssinadosEm: AGORA,
      });
      const numeros = [...kit.numeros.linhas.values()];
      expect(numeros.find((item) => item.metaNumeroId === 'num-novo')?.wabaId).toBe(novas()[0]?.id);
      expect(kit.wabas.linhas.size).toBe(4);

      expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
      expect(kit.wabas.linhas.size).toBe(4);
    });

    it('login com acesso a todas: inclui todas as da BM', async () => {
      kit.graph.inspecao = { ...kit.graph.inspecao, permissoes: permissoes(null, null) };
      await kit.sincronizar.executar({ bmId: BM_ID });
      expect(novas()).toHaveLength(3);
    });

    it('WABA que já está em outra BM da organização não muda de BM', async () => {
      kit.wabas.linhas.set('outra', waba({ id: 'outra', metaWabaId: 'nova-1', bmId: 'bm-2' }));
      await kit.sincronizar.executar({ bmId: BM_ID });
      expect(kit.wabas.obter('outra').bmId).toBe('bm-2');
      expect(novas().map((item) => item.metaWabaId)).toEqual(['nova-1', 'nova-2']);
    });

    it('números da WABA nova recusados: fica de fora e a BM segue conectada', async () => {
      kit.graph.falhas.listarNumeros = [falha(200)];
      expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
      expect(novas().map((item) => item.metaWabaId)).toEqual(['nova-2']);
      expect(kit.bms.obter(BM_ID).status).toBe('CONECTADA');
    });

    it('uma lista recusada não impede a outra', async () => {
      kit.graph.recusaWabas.set(`${META_BM}:PROPRIA`, falha(200));
      expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
      expect(novas().map((item) => item.metaWabaId)).toEqual(['nova-2']);
    });

    it.each([
      ['consulta recusada', null],
      ['token inválido', { valido: false, expira: true, permissoes: permissoes(null, null) }],
      ['sem a permissão', { valido: true, expira: true, permissoes: new Map() }],
      ['nenhuma permitida', { valido: true, expira: true, permissoes: permissoes(null, []) }],
    ])('%s: não lista as WABAs e sincroniza as gravadas', async (_caso, inspecao) => {
      if (inspecao === null) kit.graph.falhaFixa.inspecionarToken = falha(100);
      else kit.graph.inspecao = inspecao;
      expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
      expect(kit.graph.chamadasDe('listarWabasDaBm')).toEqual([]);
      expect(kit.wabas.obter(WABA_ID).sincronizadaEm).toEqual(AGORA);
    });

    it('BM conectada de novo durante a leitura: a escolha nova prevalece', async () => {
      kit.graph.antes.listarNumeros = () => {
        kit.bms.linhas.set(BM_ID, bm({ tokenCifrado: 'outro' }));
      };
      await kit.sincronizar.executar({ bmId: BM_ID });
      expect(novas()).toEqual([]);
    });
  });

  it('BM inexistente ou exigindo reautorização: IGNORADA', async () => {
    expect(await kit.sincronizar.executar({ bmId: 'bm-x' })).toBe('IGNORADA');
    kit.bms.linhas.set(BM_ID, bm({ status: 'EXIGE_REAUTORIZACAO' }));
    expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('IGNORADA');
    expect(kit.graph.chamadas).toEqual([]);
  });

  it('erro de token: marca a BM, avisa os Admins e limpa a pendência', async () => {
    kit.graph.falhaFixa.lerBm = falha(190);
    expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('REAUTORIZACAO');
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      status: 'EXIGE_REAUTORIZACAO',
      motivoReautorizacao: 'TOKEN_INVALIDO',
      sincronizacaoSolicitadaEm: null,
    });
    expect(kit.notificador.reautorizacoes).toHaveLength(1);
  });

  it.each([10, 200, 100])(
    'leitura da BM recusada (%i): sincroniza WABAs e números, com o limite da WABA',
    async (codigo) => {
      kit.bms.linhas.set(BM_ID, bm({ nome: 'Nome gravado', limiteMensagens: 'TIER_250' }));
      kit.graph.falhaFixa.lerBm = falha(codigo);
      kit.graph.waba = { ...kit.graph.waba, limiteMensagens: 'TIER_2K' };
      kit.graph.numerosPorWaba.set(META_WABA, [numeroGraph('meta-num-1', '+55 11 98888-7777')]);

      expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
      expect(kit.bms.obter(BM_ID)).toMatchObject({
        status: 'CONECTADA',
        nome: 'Nome gravado',
        limiteMensagens: 'TIER_2K',
        ultimaSincronizacaoEm: AGORA,
        erroSincronizacao: null,
      });
      expect(kit.wabas.obter('waba-2').sincronizadaEm).toEqual(AGORA);
      expect(kit.numeros.linhas.get('num-local-1')?.sincronizadoEm).toEqual(AGORA);
      expect(kit.notificador.reautorizacoes).toHaveLength(0);
    },
  );

  it('leitura da BM recusada e WABA sem limite: mantém o limite gravado', async () => {
    kit.bms.linhas.set(BM_ID, bm({ limiteMensagens: 'TIER_250' }));
    kit.graph.falhaFixa.lerBm = falha(200);
    expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('SINCRONIZADA');
    expect(kit.bms.obter(BM_ID).limiteMensagens).toBe('TIER_250');
  });

  it('falha transitória ao ler a BM: relança para a fila', async () => {
    kit.graph.falhaFixa.lerBm = falha(null, null);
    await expect(kit.sincronizar.executar({ bmId: BM_ID })).rejects.toBeInstanceOf(FalhaMeta);
    expect(kit.bms.obter(BM_ID).ultimaSincronizacaoEm).toBeNull();
  });

  it('permissão recusada na WABA: a BM exige reautorização', async () => {
    kit.graph.falhaFixa.lerWaba = falha(200);
    expect(await kit.sincronizar.executar({ bmId: BM_ID })).toBe('REAUTORIZACAO');
    expect(kit.bms.obter(BM_ID).motivoReautorizacao).toBe('PERMISSAO_REMOVIDA');
  });

  it('erro transitório: grava a mensagem simples e relança para a fila', async () => {
    kit.graph.falhaFixa.listarNumeros = falha(null, null);
    await expect(kit.sincronizar.executar({ bmId: BM_ID })).rejects.toBeInstanceOf(FalhaMeta);
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      status: 'CONECTADA',
      erroSincronizacao: 'A Meta não respondeu na última sincronização. Tentaremos de novo.',
      sincronizacaoSolicitadaEm: null,
      atualizadoEm: AGORA,
      ultimaSincronizacaoEm: null,
    });
  });

  it('recusa da Meta: grava a mensagem de recusa e relança', async () => {
    kit.graph.falhaFixa.lerWaba = falha(100);
    await expect(kit.sincronizar.executar({ bmId: BM_ID })).rejects.toBeInstanceOf(FalhaMeta);
    expect(kit.bms.obter(BM_ID).erroSincronizacao).toBe(
      'A Meta recusou a consulta desta BM. Tente sincronizar de novo mais tarde.',
    );
  });

  it('erro que não é da Meta sobe sem gravar erro de sincronização', async () => {
    kit.bms.linhas.set(BM_ID, bm({ tokenCifrado: 'cifrado(meta-token:outra)token' }));
    await expect(kit.sincronizar.executar({ bmId: BM_ID })).rejects.toThrow('contexto errado');
    expect(kit.bms.obter(BM_ID).erroSincronizacao).toBeNull();
  });
});

describe('SolicitarSincronizacaoBmCasoDeUso', () => {
  it('enfileira e marca a pendência; o segundo pedido seguido não enfileira outro', async () => {
    expect(await kit.solicitar.executar({ organizacaoId: ORG, bmId: BM_ID })).toEqual({
      sincronizacaoSolicitadaEm: AGORA,
      enfileirada: true,
    });
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      sincronizacaoSolicitadaEm: AGORA,
      atualizadoEm: AGORA,
    });
    kit.relogio.avancarSegundos(5);
    expect(await kit.solicitar.executar({ organizacaoId: ORG, bmId: BM_ID })).toEqual({
      sincronizacaoSolicitadaEm: AGORA,
      enfileirada: false,
    });
    expect(kit.agendador.sincronizacoes).toEqual([BM_ID]);
  });

  it('pendência mais velha que 10 min conta como perdida e é refeita', async () => {
    kit.bms.linhas.set(
      BM_ID,
      bm({ sincronizacaoSolicitadaEm: em(-PENDENCIA_SINCRONIZACAO_MAXIMA_MS) }),
    );
    expect(await kit.solicitar.executar({ organizacaoId: ORG, bmId: BM_ID })).toMatchObject({
      enfileirada: true,
    });
  });

  it('última sincronização há menos do intervalo mínimo: não enfileira', async () => {
    kit.bms.linhas.set(BM_ID, bm({ ultimaSincronizacaoEm: em(-30_000) }));
    expect(await kit.solicitar.executar({ organizacaoId: ORG, bmId: BM_ID })).toEqual({
      sincronizacaoSolicitadaEm: em(-30_000),
      enfileirada: false,
    });
    kit.bms.linhas.set(BM_ID, bm({ ultimaSincronizacaoEm: em(-MINUTO) }));
    expect(await kit.solicitar.executar({ organizacaoId: ORG, bmId: BM_ID })).toMatchObject({
      enfileirada: true,
    });
    expect(kit.agendador.sincronizacoes).toEqual([BM_ID]);
  });

  it('BM exigindo reautorização: recusa sem enfileirar nem marcar pendência', async () => {
    kit.bms.linhas.set(BM_ID, bm({ status: 'EXIGE_REAUTORIZACAO' }));
    await expect(kit.solicitar.executar({ organizacaoId: ORG, bmId: BM_ID })).rejects.toMatchObject(
      { codigo: 'META_BM_EXIGE_REAUTORIZACAO' },
    );
    expect(kit.agendador.sincronizacoes).toEqual([]);
    expect(kit.bms.obter(BM_ID)).toMatchObject({ sincronizacaoSolicitadaEm: null });
  });

  it('BM de outra organização: META_BM_NAO_ENCONTRADA; desativada: 503', async () => {
    await expect(
      kit.solicitar.executar({ organizacaoId: OUTRA_ORG, bmId: BM_ID }),
    ).rejects.toMatchObject({ codigo: 'META_BM_NAO_ENCONTRADA', tipo: 'NAO_ENCONTRADO' });
    kit = montar({ habilitado: false });
    await expect(kit.solicitar.executar({ organizacaoId: ORG, bmId: BM_ID })).rejects.toMatchObject(
      { codigo: 'META_INTEGRACAO_DESATIVADA' },
    );
  });
});

describe('DesconectarBmCasoDeUso', () => {
  beforeEach(() => {
    kit.wabas.linhas.set('waba-2', waba({ id: 'waba-2', metaWabaId: 'meta-waba-2' }));
    kit.bms.linhas.set('bm-outra', bm({ id: 'bm-outra', organizacaoId: OUTRA_ORG }));
    kit.wabas.linhas.set(
      'waba-outra',
      waba({ id: 'waba-outra', organizacaoId: OUTRA_ORG, bmId: 'bm-outra' }),
    );
    kit.numeros.linhas.set('num-local-1', numero());
  });

  it('cancela só a assinatura da WABA que ninguém mais usa, apaga tudo e audita', async () => {
    gravarAtivacao(kit, { status: 'FALHOU' });
    const resultado = await kit.desconectar.executar({
      organizacaoId: ORG,
      bmId: BM_ID,
      usuarioId: USUARIO,
      ip: '10.0.0.1',
      rastreio: 'req-1',
    });
    expect(resultado).toEqual({ desconectadaEm: AGORA, aviso: AVISO_DESCONEXAO });
    expect(kit.graph.chamadas).toEqual([
      { operacao: 'cancelarAssinaturaWebhooks', args: [TOKEN, 'meta-waba-2'] },
    ]);
    expect([...kit.bms.linhas.keys()]).toEqual(['bm-outra']);
    expect([...kit.wabas.linhas.keys()]).toEqual(['waba-outra']);
    expect(kit.numeros.linhas.size).toBe(0);
    expect(kit.auditoria.entradas).toEqual([
      {
        acao: 'meta.bm_desconectada',
        atorTipo: 'USUARIO',
        atorId: USUARIO,
        organizacaoId: ORG,
        recursoTipo: 'meta_bm',
        recursoId: BM_ID,
        ip: '10.0.0.1',
        rastreio: 'req-1',
        dados: { metaBmId: META_BM, wabas: 2 },
      },
    ]);
  });

  it('falha ao cancelar a assinatura só gera aviso no log', async () => {
    kit.graph.falhaFixa.cancelarAssinaturaWebhooks = falha(null, null);
    await kit.desconectar.executar({ organizacaoId: ORG, bmId: BM_ID, usuarioId: USUARIO });
    expect(kit.bms.linhas.has(BM_ID)).toBe(false);
    expect(kit.auditoria.entradas[0]).toMatchObject({ dados: { metaBmId: META_BM, wabas: 2 } });
    expect(kit.auditoria.entradas[0]).not.toHaveProperty('ip');
    expect(kit.logger.registros).toEqual([
      {
        nivel: 'warn',
        dados: expect.objectContaining({ bmId: BM_ID, wabaId: 'waba-2' }),
        mensagem: 'falha ao cancelar a assinatura de webhooks da waba',
      },
    ]);
  });

  it('com ativação em andamento: 409 sem chamar a Meta nem apagar', async () => {
    gravarAtivacao(kit);
    await expect(
      kit.desconectar.executar({ organizacaoId: ORG, bmId: BM_ID, usuarioId: USUARIO }),
    ).rejects.toMatchObject({ codigo: 'META_BM_COM_ATIVACAO_EM_ANDAMENTO', tipo: 'CONFLITO' });
    expect(kit.graph.chamadas).toEqual([]);
    expect(kit.bms.linhas.has(BM_ID)).toBe(true);
  });

  it('cancela as assinaturas só depois do commit, com a BM já apagada', async () => {
    const apagadaAntes: boolean[] = [];
    kit.graph.antes.cancelarAssinaturaWebhooks = () => {
      apagadaAntes.push(!kit.bms.linhas.has(BM_ID));
    };
    await kit.desconectar.executar({ organizacaoId: ORG, bmId: BM_ID, usuarioId: USUARIO });
    expect(apagadaAntes).toEqual([true]);
  });

  it('BM de outra organização: 404; integração desativada: 503', async () => {
    await expect(
      kit.desconectar.executar({ organizacaoId: OUTRA_ORG, bmId: BM_ID, usuarioId: USUARIO }),
    ).rejects.toMatchObject({ codigo: 'META_BM_NAO_ENCONTRADA' });
    kit = montar({ habilitado: false });
    await expect(
      kit.desconectar.executar({ organizacaoId: ORG, bmId: BM_ID, usuarioId: USUARIO }),
    ).rejects.toMatchObject({ codigo: 'META_INTEGRACAO_DESATIVADA' });
  });
});

describe('MarcarBmExigeReautorizacaoCasoDeUso', () => {
  it('marca, avisa uma vez por ciclo de conexão e registra no log', async () => {
    expect(await kit.marcar.executar({ bmId: BM_ID, motivo: 'PARTNER_REMOVED' })).toBe(true);
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      status: 'EXIGE_REAUTORIZACAO',
      motivoReautorizacao: 'PARTNER_REMOVED',
    });
    expect(kit.notificador.reautorizacoes).toEqual([
      {
        organizacaoId: ORG,
        bmId: BM_ID,
        nomeBm: 'BM Loja',
        chave: `meta.reautorizacao_necessaria:bm:${BM_ID}:${em(-24 * HORA).toISOString()}`,
      },
    ]);
    expect(kit.logger.registros).toEqual([
      {
        nivel: 'warn',
        dados: { bmId: BM_ID, organizacaoId: ORG, motivo: 'PARTNER_REMOVED' },
        mensagem: 'bm da meta exige reautorizacao',
      },
    ]);

    expect(await kit.marcar.executar({ bmId: BM_ID, motivo: 'PARTNER_REMOVED' })).toBe(false);
    expect(kit.notificador.reautorizacoes).toHaveLength(1);
    expect(kit.logger.registros).toHaveLength(1);
  });

  it('ciclo da reautorização e BM sem nome usam reautorizadaEm e o id da Meta', async () => {
    kit.bms.linhas.set(BM_ID, bm({ nome: null, reautorizadaEm: em(-HORA) }));
    await kit.marcar.executar({ bmId: BM_ID, motivo: 'TOKEN_INVALIDO' });
    expect(kit.notificador.reautorizacoes).toEqual([
      expect.objectContaining({
        nomeBm: META_BM,
        chave: `meta.reautorizacao_necessaria:bm:${BM_ID}:${em(-HORA).toISOString()}`,
      }),
    ]);
  });

  it('BM inexistente: falso, sem aviso', async () => {
    expect(await kit.marcar.executar({ bmId: 'bm-x', motivo: 'TOKEN_INVALIDO' })).toBe(false);
    expect(kit.notificador.reautorizacoes).toEqual([]);
    expect(kit.bms.marcas).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Preparação, sinalização, varredura, rotina e PIN
// ---------------------------------------------------------------------------------------------

function entradaPreparar(mudancas: Partial<EntradaPrepararAtivacao> = {}): EntradaPrepararAtivacao {
  return {
    organizacaoId: ORG,
    pedidoId: 'pedido-2',
    usuarioId: USUARIO,
    wabaId: WABA_ID,
    nomeExibicao: '  Loja Exemplo  ',
    ...mudancas,
  };
}

describe('PrepararAtivacaoWabaCasoDeUso', () => {
  it('grava a ativação em AGUARDANDO_NUMERO com o nome aparado e audita', async () => {
    await kit.preparar.executar(entradaPreparar());
    expect(kit.ativacoes.props(idGerado(1))).toMatchObject({
      organizacaoId: ORG,
      pedidoId: 'pedido-2',
      wabaId: WABA_ID,
      metaWabaId: META_WABA,
      nomeExibicao: 'Loja Exemplo',
      etapa: 'AGUARDANDO_NUMERO',
      status: 'EM_ANDAMENTO',
      criadoPorUsuarioId: USUARIO,
      criadoEm: AGORA,
      pinCifrado: null,
    });
    expect(kit.auditoria.entradas).toEqual([
      {
        acao: 'meta.ativacao_iniciada',
        atorTipo: 'USUARIO',
        atorId: USUARIO,
        organizacaoId: ORG,
        recursoTipo: 'ativacao_waba',
        recursoId: idGerado(1),
        dados: { pedidoId: 'pedido-2', wabaId: WABA_ID, nomeExibicao: 'Loja Exemplo' },
      },
    ]);
  });

  it('teto: ativação cujo número já foi sincronizado não conta duas vezes', async () => {
    kit.bms.linhas.set(BM_ID, bm({ maxNumeros: 2 }));
    kit.numeros.linhas.set('num-local-1', numero());
    gravarAtivacao(kit, { ...NUMERO_ADICIONADO, metaNumeroId: 'meta-num-1' });
    await kit.preparar.executar(entradaPreparar());
    expect(kit.ativacoes.linhas.has(idGerado(1))).toBe(true);
  });

  it('teto de números conhecido e ainda não atingido: aceita', async () => {
    kit.bms.linhas.set(BM_ID, bm({ maxNumeros: 3 }));
    kit.numeros.linhas.set('num-local-1', numero());
    gravarAtivacao(kit);
    await kit.preparar.executar(entradaPreparar());
    expect(kit.ativacoes.linhas.has(idGerado(1))).toBe(true);
  });

  it.each<[string, (kit: Kit) => void, Partial<EntradaPrepararAtivacao>, string, string]>([
    [
      'nome curto',
      () => undefined,
      { nomeExibicao: 'AB' },
      'META_NOME_EXIBICAO_INVALIDO',
      'VALIDACAO',
    ],
    [
      'nome com quebra de linha',
      () => undefined,
      { nomeExibicao: 'Loja\nExemplo' },
      'META_NOME_EXIBICAO_INVALIDO',
      'VALIDACAO',
    ],
    [
      'WABA de outra organização',
      () => undefined,
      { organizacaoId: OUTRA_ORG },
      'META_WABA_NAO_ENCONTRADA',
      'NAO_ENCONTRADO',
    ],
    [
      'BM exigindo reautorização',
      (k) => k.bms.linhas.set(BM_ID, bm({ status: 'EXIGE_REAUTORIZACAO' })),
      {},
      'META_BM_EXIGE_REAUTORIZACAO',
      'REGRA_NEGOCIO',
    ],
    [
      'BM apagada',
      (k) => k.bms.linhas.delete(BM_ID),
      {},
      'META_BM_EXIGE_REAUTORIZACAO',
      'REGRA_NEGOCIO',
    ],
    [
      'WABA banida',
      (k) => k.wabas.linhas.set(WABA_ID, waba({ situacaoConta: 'BANIDA' })),
      {},
      'META_WABA_INDISPONIVEL',
      'REGRA_NEGOCIO',
    ],
    [
      'teto de números atingido (números + ativações em andamento)',
      (k) => {
        k.bms.linhas.set(BM_ID, bm({ maxNumeros: 2 }));
        k.numeros.linhas.set('num-local-1', numero());
        gravarAtivacao(k);
      },
      {},
      'META_BM_LIMITE_NUMEROS',
      'REGRA_NEGOCIO',
    ],
  ])('recusa: %s', async (_nome, preparar, entrada, codigo, tipo) => {
    preparar(kit);
    const antes = kit.ativacoes.linhas.size;
    await expect(kit.preparar.executar(entradaPreparar(entrada))).rejects.toMatchObject({
      codigo,
      tipo,
    });
    expect(kit.ativacoes.linhas.size).toBe(antes);
    expect(kit.auditoria.entradas).toEqual([]);
  });

  it('saúde BLOCKED não impede a ativação (ADR-022)', async () => {
    kit.wabas.linhas.set(WABA_ID, waba({ saude: 'BLOCKED' }));
    await kit.preparar.executar(entradaPreparar());
    expect(kit.ativacoes.linhas.size).toBe(1);
  });

  it('mensagens de recusa citam o motivo e o limite', async () => {
    kit.wabas.linhas.set(WABA_ID, waba({ situacaoConta: 'BANIDA' }));
    await expect(kit.preparar.executar(entradaPreparar())).rejects.toMatchObject({
      mensagemUsuario: expect.stringContaining('a Meta baniu a conta'),
    });
    kit.wabas.linhas.set(WABA_ID, waba());
    kit.bms.linhas.set(BM_ID, bm({ maxNumeros: 0 }));
    await expect(kit.preparar.executar(entradaPreparar())).rejects.toMatchObject({
      codigo: 'META_BM_LIMITE_NUMEROS',
      contexto: { bmId: BM_ID, limite: 0 },
    });
  });

  it('integração desativada: META_INTEGRACAO_DESATIVADA', async () => {
    kit = montar({ habilitado: false });
    await expect(kit.preparar.executar(entradaPreparar())).rejects.toMatchObject({
      codigo: 'META_INTEGRACAO_DESATIVADA',
    });
  });
});

describe('SinalizarAtivacaoPedidoCasoDeUso', () => {
  it('enfileira o próximo passo só de ativação em andamento', async () => {
    expect(await kit.sinalizar.executar({ pedidoId: PEDIDO_ID })).toBe(false);
    gravarAtivacao(kit, { status: 'FALHOU' });
    expect(await kit.sinalizar.executar({ pedidoId: PEDIDO_ID })).toBe(false);
    gravarAtivacao(kit, CODIGO_SOLICITADO);
    expect(await kit.sinalizar.executar({ pedidoId: PEDIDO_ID })).toBe(true);
    expect(kit.agendador.avancos).toEqual([
      { ativacaoId: ATIVACAO_ID, etapa: 'CODIGO_SOLICITADO', atrasoMs: undefined },
    ]);
  });
});

describe('VarrerAtivacoesPendentesCasoDeUso', () => {
  it('reenfileira as ativações em andamento paradas há mais de 2 min', async () => {
    gravarAtivacao(kit);
    gravarAtivacao(kit, { id: 'ativ-recente', atualizadoEm: em(-MINUTO) });
    gravarAtivacao(kit, { id: 'ativ-falhou', status: 'FALHOU' });
    expect(await kit.varrer.executar()).toEqual({ reenfileiradas: 1 });
    expect(kit.ativacoes.ultimaVarredura).toEqual({
      antesDe: em(-ATIVACAO_PARADA_MS),
      limite: LOTE_VARREDURA_ATIVACOES,
    });
    expect(kit.agendador.avancos).toEqual([
      { ativacaoId: ATIVACAO_ID, etapa: 'varredura', atrasoMs: undefined },
    ]);
  });
});

describe('AgendarSincronizacoesCasoDeUso', () => {
  it('enfileira uma sincronização por BM conectada', async () => {
    kit.bms.linhas.set('bm-2', bm({ id: 'bm-2' }));
    kit.bms.linhas.set('bm-3', bm({ id: 'bm-3', status: 'EXIGE_REAUTORIZACAO' }));
    expect(await kit.agendarSincronizacoes.executar()).toEqual({ enfileiradas: 2 });
    expect(kit.agendador.sincronizacoes).toEqual([BM_ID, 'bm-2']);
  });
});

describe('VerPinAtivacaoCasoDeUso', () => {
  it('devolve o PIN decifrado com o aviso e audita meta.pin_visualizado', async () => {
    gravarAtivacao(kit, { ...CODIGO_CONFIRMADO, pinCifrado: 'cifrado(meta-pin:ativ-1)123456' });
    expect(
      await kit.verPin.executar({
        organizacaoId: ORG,
        ativacaoId: ATIVACAO_ID,
        usuarioId: USUARIO,
        ip: '10.0.0.1',
        rastreio: 'req-1',
      }),
    ).toEqual({ pin: '123456', aviso: AVISO_PIN });
    expect(kit.auditoria.entradas).toEqual([
      {
        acao: 'meta.pin_visualizado',
        atorTipo: 'USUARIO',
        atorId: USUARIO,
        organizacaoId: ORG,
        recursoTipo: 'ativacao_waba',
        recursoId: ATIVACAO_ID,
        ip: '10.0.0.1',
        rastreio: 'req-1',
      },
    ]);
    expect(JSON.stringify(kit.auditoria.entradas)).not.toContain('123456');

    await kit.verPin.executar({ organizacaoId: ORG, ativacaoId: ATIVACAO_ID, usuarioId: USUARIO });
    expect(kit.auditoria.entradas[1]).not.toHaveProperty('ip');
  });

  it('sem PIN: 404 META_PIN_INDISPONIVEL sem auditar; outra organização: 404', async () => {
    gravarAtivacao(kit, CODIGO_SOLICITADO);
    await expect(
      kit.verPin.executar({ organizacaoId: ORG, ativacaoId: ATIVACAO_ID, usuarioId: USUARIO }),
    ).rejects.toMatchObject({ codigo: 'META_PIN_INDISPONIVEL', tipo: 'NAO_ENCONTRADO' });
    await expect(
      kit.verPin.executar({
        organizacaoId: OUTRA_ORG,
        ativacaoId: ATIVACAO_ID,
        usuarioId: USUARIO,
      }),
    ).rejects.toMatchObject({ codigo: 'META_ATIVACAO_NAO_ENCONTRADA' });
    expect(kit.auditoria.entradas).toEqual([]);
  });

  it('integração desativada: 503', async () => {
    kit = montar({ habilitado: false });
    await expect(
      kit.verPin.executar({ organizacaoId: ORG, ativacaoId: ATIVACAO_ID, usuarioId: USUARIO }),
    ).rejects.toMatchObject({ codigo: 'META_INTEGRACAO_DESATIVADA' });
  });
});

// ---------------------------------------------------------------------------------------------
// Webhook da Meta
// ---------------------------------------------------------------------------------------------

describe('VerificarWebhookMetaCasoDeUso', () => {
  it('devolve o desafio com modo subscribe e token correto', () => {
    expect(
      kit.verificarWebhook.executar({ modo: 'subscribe', token: 'verifica-1', desafio: 'abc' }),
    ).toBe('abc');
  });

  it.each([
    { modo: 'subscribe', token: 'errado', desafio: 'abc' },
    { modo: 'unsubscribe', token: 'verifica-1', desafio: 'abc' },
    { modo: undefined, token: 'verifica-1', desafio: 'abc' },
    { modo: 'subscribe', token: undefined, desafio: 'abc' },
    { modo: 'subscribe', token: 'verifica-1', desafio: undefined },
  ])('recusa com 403: %j', (entrada) => {
    expect(() => kit.verificarWebhook.executar(entrada)).toThrow(
      expect.objectContaining({ codigo: 'META_WEBHOOK_VERIFICACAO_INVALIDA', tipo: 'PROIBIDO' }),
    );
  });

  it('sem token de verificação configurado: 403; integração desativada: 404', () => {
    kit = montar({ tokenVerificacaoWebhook: null });
    const entrada = { modo: 'subscribe', token: 'verifica-1', desafio: 'abc' };
    expect(() => kit.verificarWebhook.executar(entrada)).toThrow(
      'META_WEBHOOK_VERIFICACAO_INVALIDA',
    );
    kit = montar({ habilitado: false });
    expect(() => kit.verificarWebhook.executar(entrada)).toThrow(
      expect.objectContaining({ codigo: 'META_INTEGRACAO_DESATIVADA', tipo: 'NAO_ENCONTRADO' }),
    );
  });
});

describe('ReceberWebhookMetaCasoDeUso', () => {
  const corpoBruto = new TextEncoder().encode('{"object":"whatsapp_business_account"}');
  const corpo = { object: 'whatsapp_business_account' };
  const resumo = 'resumo:{"object":"whatsapp_business_account"}';

  it('assinatura válida enfileira; o mesmo corpo de novo é REPETIDO', async () => {
    const entrada = { corpoBruto, cabecalhoAssinatura: 'sha256=valida', corpo };
    expect(await kit.receberWebhook.executar(entrada)).toBe('ENFILEIRADO');
    expect(await kit.receberWebhook.executar(entrada)).toBe('REPETIDO');
    expect(kit.agendador.webhooks).toEqual([{ resumo, corpo }]);
    expect(kit.deduplicador.ttls).toEqual([
      DEDUPLICACAO_WEBHOOK_META_SEGUNDOS,
      DEDUPLICACAO_WEBHOOK_META_SEGUNDOS,
    ]);
    expect(DEDUPLICACAO_WEBHOOK_META_SEGUNDOS).toBe(7 * 24 * 60 * 60);
  });

  it.each([
    { corpoBruto, cabecalhoAssinatura: 'sha256=errada', presente: true },
    { corpoBruto, cabecalhoAssinatura: undefined, presente: false },
    { corpoBruto: null, cabecalhoAssinatura: 'sha256=valida', presente: true },
  ])(
    'assinatura inválida ou ausente: 401, nada enfileirado e aviso no log',
    async ({ corpoBruto: bruto, cabecalhoAssinatura, presente }) => {
      await expect(
        kit.receberWebhook.executar({ corpoBruto: bruto, cabecalhoAssinatura, corpo }),
      ).rejects.toMatchObject({
        codigo: 'META_WEBHOOK_ASSINATURA_INVALIDA',
        tipo: 'NAO_AUTENTICADO',
      });
      expect(kit.agendador.webhooks).toEqual([]);
      expect(kit.deduplicador.vistas.size).toBe(0);
      expect(kit.logger.registros).toEqual([
        {
          nivel: 'warn',
          dados: { assinaturaPresente: presente },
          mensagem: 'webhook da meta com assinatura invalida',
        },
      ]);
    },
  );

  it('falha ao enfileirar desfaz a marca para a Meta reenviar', async () => {
    kit.agendador.erroWebhook = new Error('redis fora');
    const entrada = { corpoBruto, cabecalhoAssinatura: 'sha256=valida', corpo };
    await expect(kit.receberWebhook.executar(entrada)).rejects.toThrow('redis fora');
    expect(kit.deduplicador.esquecidas).toEqual([resumo]);
    kit.agendador.erroWebhook = null;
    expect(await kit.receberWebhook.executar(entrada)).toBe('ENFILEIRADO');
  });

  it('integração desativada: 404 sem conferir a assinatura', async () => {
    kit = montar({ habilitado: false });
    await expect(
      kit.receberWebhook.executar({ corpoBruto, cabecalhoAssinatura: 'sha256=valida', corpo }),
    ).rejects.toMatchObject({ codigo: 'META_INTEGRACAO_DESATIVADA', tipo: 'NAO_ENCONTRADO' });
  });
});

describe('ProcessarWebhookMetaCasoDeUso', () => {
  beforeEach(() => {
    kit.bms.linhas.set('bm-outra', bm({ id: 'bm-outra', organizacaoId: OUTRA_ORG }));
    kit.wabas.linhas.set(
      'waba-outra',
      waba({ id: 'waba-outra', organizacaoId: OUTRA_ORG, bmId: 'bm-outra' }),
    );
    kit.numeros.linhas.set('num-local-1', numero());
    kit.numeros.linhas.set(
      'num-local-outra',
      numero({
        id: 'num-local-outra',
        organizacaoId: OUTRA_ORG,
        wabaId: 'waba-outra',
        numeroExibicao: '5511988887777',
      }),
    );
  });

  it('DISABLED_UPDATE marca a WABA como BANIDA nas duas organizações e recusa ativações', async () => {
    expect(
      await kit.processarWebhook.executar([
        {
          campo: 'account_update',
          metaWabaId: META_WABA,
          evento: 'DISABLED_UPDATE',
          estadoBanimento: 'DISABLE',
        },
      ]),
    ).toEqual({ aplicadas: 1, ignoradas: 0 });
    expect(kit.wabas.obter(WABA_ID)).toMatchObject({
      situacaoConta: 'BANIDA',
      atualizadoEm: AGORA,
    });
    expect(kit.wabas.obter('waba-outra').situacaoConta).toBe('BANIDA');
    await expect(kit.preparar.executar(entradaPreparar())).rejects.toMatchObject({
      codigo: 'META_WABA_INDISPONIVEL',
    });
  });

  it.each<[string, string | null, string]>([
    ['ACCOUNT_RESTRICTION', null, 'RESTRITA'],
    ['DISABLED_UPDATE', 'SCHEDULE_FOR_DISABLE', 'BANIMENTO_AGENDADO'],
    ['DISABLED_UPDATE', 'REINSTATE', 'NORMAL'],
    ['ACCOUNT_RECONNECTED', null, 'NORMAL'],
  ])('account_update %s (%s) grava a situação %s', async (evento, estadoBanimento, situacao) => {
    kit.wabas.linhas.set(WABA_ID, waba({ situacaoConta: 'BANIDA' }));
    await kit.processarWebhook.executar([
      { campo: 'account_update', metaWabaId: META_WABA, evento, estadoBanimento },
    ]);
    expect(kit.wabas.obter(WABA_ID).situacaoConta).toBe(situacao);
  });

  it('desinstalação do app marca cada BM que tem a WABA', async () => {
    expect(
      await kit.processarWebhook.executar([
        {
          campo: 'account_update',
          metaWabaId: META_WABA,
          evento: 'PARTNER_APP_UNINSTALLED',
          estadoBanimento: null,
        },
      ]),
    ).toEqual({ aplicadas: 1, ignoradas: 0 });
    expect(kit.bms.marcas.map((marca) => [marca.id, marca.motivo])).toEqual([
      [BM_ID, 'PARTNER_APP_UNINSTALLED'],
      ['bm-outra', 'PARTNER_APP_UNINSTALLED'],
    ]);
    expect(kit.bms.obter(BM_ID).status).toBe('EXIGE_REAUTORIZACAO');
    expect(kit.bms.obter('bm-outra').status).toBe('EXIGE_REAUTORIZACAO');
    expect(kit.notificador.reautorizacoes.map((aviso) => aviso.organizacaoId)).toEqual([
      ORG,
      OUTRA_ORG,
    ]);
  });

  it('account_update sem efeito (PARTNER_APP_INSTALLED) só gera log info', async () => {
    expect(
      await kit.processarWebhook.executar([
        {
          campo: 'account_update',
          metaWabaId: META_WABA,
          evento: 'PARTNER_APP_INSTALLED',
          estadoBanimento: null,
        },
      ]),
    ).toEqual({ aplicadas: 0, ignoradas: 1 });
    expect(kit.logger.registros).toEqual([
      {
        nivel: 'info',
        dados: { evento: 'PARTNER_APP_INSTALLED' },
        mensagem: 'account_update da meta sem efeito',
      },
    ]);
    expect(kit.wabas.obter(WABA_ID).situacaoConta).toBe('NORMAL');
  });

  it('phone_number_name_update grava nome, decisão e motivo simples nas duas organizações', async () => {
    const resultado = await kit.processarWebhook.executar([
      {
        campo: 'phone_number_name_update',
        metaWabaId: META_WABA,
        numeroExibicao: '+55 (11) 98888-7777',
        nomeSolicitado: 'Loja Nova',
        decisao: 'REJECTED',
        motivoRecusa: 'NAME_FORMAT_UNACCEPTABLE',
      },
      {
        campo: 'phone_number_name_update',
        metaWabaId: META_WABA,
        numeroExibicao: '+55 11 91111-2222',
        nomeSolicitado: 'Outro',
        decisao: 'APPROVED',
        motivoRecusa: null,
      },
    ]);
    expect(resultado).toEqual({ aplicadas: 1, ignoradas: 1 });
    for (const id of ['num-local-1', 'num-local-outra']) {
      expect(kit.numeros.linhas.get(id)).toMatchObject({
        nomeSolicitado: 'Loja Nova',
        decisaoNome: 'REJECTED',
        motivoRecusaNome: 'o formato do nome não é aceito pela Meta',
      });
    }
  });

  it('phone_number_quality_update grava o limite do número', async () => {
    await kit.processarWebhook.executar([
      {
        campo: 'phone_number_quality_update',
        metaWabaId: META_WABA,
        numeroExibicao: '5511988887777',
        limite: 'TIER_10K',
      },
    ]);
    expect(kit.numeros.linhas.get('num-local-1')?.limiteMensagens).toBe('TIER_10K');
    expect(kit.numeros.linhas.get('num-local-outra')?.limiteMensagens).toBe('TIER_10K');
  });

  it('business_capability_update grava limite e teto na BM; campo nulo não sobrescreve', async () => {
    kit.bms.linhas.set(BM_ID, bm({ limiteMensagens: 'TIER_1K', maxNumeros: 2 }));
    await kit.processarWebhook.executar([
      {
        campo: 'business_capability_update',
        metaWabaId: META_WABA,
        limite: 'TIER_100K',
        maxNumeros: 20,
      },
    ]);
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      limiteMensagens: 'TIER_100K',
      maxNumeros: 20,
      atualizadoEm: AGORA,
    });
    expect(kit.bms.obter('bm-outra').maxNumeros).toBe(20);

    kit.relogio.avancarSegundos(10);
    await kit.processarWebhook.executar([
      {
        campo: 'business_capability_update',
        metaWabaId: META_WABA,
        limite: null,
        maxNumeros: null,
      },
    ]);
    expect(kit.bms.obter(BM_ID)).toMatchObject({
      limiteMensagens: 'TIER_100K',
      maxNumeros: 20,
      atualizadoEm: em(10_000),
    });
  });

  it('account_alerts grava o último alerta nas WABAs', async () => {
    await kit.processarWebhook.executar([
      { campo: 'account_alerts', metaWabaId: META_WABA, tipoAlerta: 'OBA_APPROVED' },
    ]);
    for (const id of [WABA_ID, 'waba-outra']) {
      expect(kit.wabas.obter(id)).toMatchObject({
        ultimoAlertaTipo: 'OBA_APPROVED',
        ultimoAlertaEm: AGORA,
      });
    }
  });

  it('campo sem tratamento e WABA desconhecida são ignorados', async () => {
    const alteracoes: AlteracaoWebhookMeta[] = [
      { campo: 'outro', metaWabaId: META_WABA, nome: 'message_template_status_update' },
      { campo: 'account_alerts', metaWabaId: 'meta-waba-x', tipoAlerta: 'X' },
    ];
    expect(await kit.processarWebhook.executar(alteracoes)).toEqual({ aplicadas: 0, ignoradas: 2 });
    expect(kit.logger.registros).toEqual([
      {
        nivel: 'info',
        dados: { campo: 'message_template_status_update' },
        mensagem: 'webhook da meta sem tratamento ignorado',
      },
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Leitura e configuração
// ---------------------------------------------------------------------------------------------

describe('listagens e consultas', () => {
  it('ListarBms devolve as BMs da organização sem token', async () => {
    kit.bms.linhas.set('bm-outra', bm({ id: 'bm-outra', organizacaoId: OUTRA_ORG }));
    const bms = await kit.listarBms.executar({ organizacaoId: ORG });
    expect(bms.map((item) => item.id)).toEqual([BM_ID]);
    expect(bms[0]).not.toHaveProperty('tokenCifrado');
    expect(JSON.stringify(bms)).not.toContain(TOKEN);
  });

  it('ListarWabas calcula a disponibilidade e filtra as disponíveis', async () => {
    kit.bms.linhas.set('bm-2', bm({ id: 'bm-2', status: 'EXIGE_REAUTORIZACAO' }));
    kit.wabas.linhas.set('waba-2', waba({ id: 'waba-2', bmId: 'bm-2' }));
    kit.wabas.linhas.set('waba-3', waba({ id: 'waba-3', situacaoConta: 'BANIMENTO_AGENDADO' }));
    kit.wabas.linhas.set('waba-orfa', waba({ id: 'waba-orfa', bmId: 'bm-apagada' }));

    const todas = await kit.listarWabas.executar({ organizacaoId: ORG });
    expect(
      todas.map((item) => [item.id, item.disponivelParaAtivacao, item.motivoIndisponivel]),
    ).toEqual([
      [WABA_ID, true, null],
      ['waba-2', false, 'a BM precisa ser reconectada à Meta'],
      ['waba-3', false, 'a Meta agendou o banimento da conta'],
      ['waba-orfa', false, 'a BM precisa ser reconectada à Meta'],
    ]);
    const disponiveis = await kit.listarWabas.executar({
      organizacaoId: ORG,
      disponivelParaAtivacao: true,
    });
    expect(disponiveis.map((item) => item.id)).toEqual([WABA_ID]);
    const explicitas = await kit.listarWabas.executar({
      organizacaoId: ORG,
      disponivelParaAtivacao: false,
    });
    expect(explicitas).toHaveLength(4);
  });

  it('ListarNumerosWaba: números da WABA; WABA de outra organização é 404', async () => {
    kit.numeros.linhas.set('num-local-1', numero());
    expect(
      (await kit.listarNumeros.executar({ organizacaoId: ORG, wabaId: WABA_ID })).map(
        (item) => item.id,
      ),
    ).toEqual(['num-local-1']);
    await expect(
      kit.listarNumeros.executar({ organizacaoId: OUTRA_ORG, wabaId: WABA_ID }),
    ).rejects.toMatchObject({ codigo: 'META_WABA_NAO_ENCONTRADA' });
  });

  it('ListarAtivacoesWaba repassa o filtro e devolve a visão sem PIN', async () => {
    gravarAtivacao(kit, {
      ...CODIGO_CONFIRMADO,
      status: 'FALHOU',
      pinCifrado: 'cifrado(meta-pin:ativ-1)123456',
      erroCodigo: 'META_REGISTRO_RECUSADO',
      erroMensagem: MENSAGENS_ATIVACAO.META_REGISTRO_RECUSADO,
      falhouEm: AGORA,
    });
    const filtro: FiltroAtivacoes = {
      organizacaoId: ORG,
      pedidoId: PEDIDO_ID,
      status: 'FALHOU',
      pagina: 2,
      tamanho: 10,
    };
    const pagina = await kit.listarAtivacoes.executar(filtro);
    expect(kit.ativacoes.ultimoFiltro).toEqual(filtro);
    expect(pagina).toMatchObject({ total: 1, pagina: 2, tamanho: 10 });
    expect(pagina.itens[0]).toMatchObject({
      id: ATIVACAO_ID,
      temPin: true,
      erro: {
        codigo: 'META_REGISTRO_RECUSADO',
        mensagem: MENSAGENS_ATIVACAO.META_REGISTRO_RECUSADO,
      },
      etapas: { codigoConfirmadoEm: em(-20 * MINUTO), falhouEm: AGORA, registradoEm: null },
    });
    expect(JSON.stringify(pagina)).not.toContain('123456');
  });

  it('ObterAtivacaoWaba: visão da organização; outra organização é 404', async () => {
    gravarAtivacao(kit, { erroCodigo: 'META_INDISPONIVEL', erroMensagem: null });
    expect(
      await kit.obterAtivacao.executar({ organizacaoId: ORG, ativacaoId: ATIVACAO_ID }),
    ).toMatchObject({ temPin: false, erro: { codigo: 'META_INDISPONIVEL', mensagem: '' } });
    gravarAtivacao(kit);
    expect(
      (await kit.obterAtivacao.executar({ organizacaoId: ORG, ativacaoId: ATIVACAO_ID })).erro,
    ).toBeNull();
    await expect(
      kit.obterAtivacao.executar({ organizacaoId: OUTRA_ORG, ativacaoId: ATIVACAO_ID }),
    ).rejects.toMatchObject({ codigo: 'META_ATIVACAO_NAO_ENCONTRADA' });
  });

  it('ObterBm: BM com as WABAs (disponibilidade pelo status da BM); outra organização é 404', async () => {
    kit.bms.linhas.set(BM_ID, bm({ status: 'EXIGE_REAUTORIZACAO' }));
    const detalhe = await kit.obterBm.executar({ organizacaoId: ORG, bmId: BM_ID });
    expect(detalhe).toMatchObject({ id: BM_ID, status: 'EXIGE_REAUTORIZACAO' });
    expect(detalhe.wabas).toEqual([
      expect.objectContaining({ id: WABA_ID, disponivelParaAtivacao: false }),
    ]);
    expect(detalhe).not.toHaveProperty('tokenCifrado');
    await expect(
      kit.obterBm.executar({ organizacaoId: OUTRA_ORG, bmId: BM_ID }),
    ).rejects.toMatchObject({ codigo: 'META_BM_NAO_ENCONTRADA' });
  });

  it('integração desativada: toda listagem e consulta responde 503', async () => {
    kit = montar({ habilitado: false });
    const chamadas: (() => Promise<unknown>)[] = [
      () => kit.listarBms.executar({ organizacaoId: ORG }),
      () => kit.listarWabas.executar({ organizacaoId: ORG }),
      () => kit.listarNumeros.executar({ organizacaoId: ORG, wabaId: WABA_ID }),
      () => kit.listarAtivacoes.executar({ organizacaoId: ORG, pagina: 1, tamanho: 20 }),
      () => kit.obterAtivacao.executar({ organizacaoId: ORG, ativacaoId: ATIVACAO_ID }),
      () => kit.obterBm.executar({ organizacaoId: ORG, bmId: BM_ID }),
    ];
    for (const chamada of chamadas) {
      await expect(chamada()).rejects.toMatchObject({
        codigo: 'META_INTEGRACAO_DESATIVADA',
        tipo: 'INDISPONIVEL',
      });
    }
  });
});

describe('ObterConfiguracaoMetaCasoDeUso e exigirMetaHabilitada', () => {
  it('diz só se a integração está ativa', () => {
    expect(kit.obterConfiguracao.executar()).toEqual({ habilitado: true });
    kit = montar({ habilitado: false });
    expect(kit.obterConfiguracao.executar()).toEqual({ habilitado: false });
  });

  it('exigirMetaHabilitada lança META_INTEGRACAO_DESATIVADA só com a integração desligada', () => {
    expect(() => {
      exigirMetaHabilitada(opcoesMeta());
    }).not.toThrow();
    let capturado: unknown = null;
    try {
      exigirMetaHabilitada(opcoesMeta({ habilitado: false }));
    } catch (erro) {
      capturado = erro;
    }
    expect(capturado).toBeInstanceOf(ErroDominio);
    expect(capturado).toMatchObject({ codigo: 'META_INTEGRACAO_DESATIVADA', tipo: 'INDISPONIVEL' });
  });
});
