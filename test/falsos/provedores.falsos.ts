import type { GeradorId } from '../../src/compartilhado/aplicacao/gerador-id.porta';
import type { GerenciadorTransacao } from '../../src/compartilhado/aplicacao/gerenciador-transacao.porta';
import type {
  LimitadorRequisicoes,
  ResultadoLimite,
} from '../../src/compartilhado/aplicacao/limitador-requisicoes.porta';
import type { PublicadorEventos } from '../../src/compartilhado/aplicacao/publicador-eventos.porta';
import type {
  EntradaAuditoria,
  RegistradorAuditoria,
} from '../../src/compartilhado/aplicacao/registrador-auditoria.porta';
import type { Relogio } from '../../src/compartilhado/aplicacao/relogio.porta';
import type { Cifrador } from '../../src/compartilhado/aplicacao/cifrador.porta';
import { Dinheiro } from '../../src/compartilhado/dominio/dinheiro';
import type { EventoDominio } from '../../src/compartilhado/dominio/evento-dominio';
import type { AgendadorSaldoPorta } from '../../src/modulos/provedores/aplicacao/portas/agendador-saldo.porta';
import type { AgendadorTentativasPorta } from '../../src/modulos/provedores/aplicacao/portas/agendador-tentativas.porta';
import type {
  CacheOfertasPorta,
  OfertaEmCache,
} from '../../src/modulos/provedores/aplicacao/portas/cache-ofertas.porta';
import type {
  CotacaoRepositorio,
  NovaCotacao,
} from '../../src/modulos/provedores/aplicacao/portas/cotacao.repositorio';
import type { DeduplicadorWebhookPorta } from '../../src/modulos/provedores/aplicacao/portas/deduplicador-webhook.porta';
import type {
  NotificacaoPlataforma,
  NotificadorPlataformaPorta,
} from '../../src/modulos/provedores/aplicacao/portas/notificador-plataforma.porta';
import type { OpcoesProvedores } from '../../src/modulos/provedores/aplicacao/portas/opcoes-provedores';
import type {
  CapacidadesProvedor,
  CompraNumero,
  EstadoConsultado,
  NumeroComprado,
  OfertaConsultada,
  ProvedorNumerosPorta,
  ResultadoCancelamentoProvedor,
} from '../../src/modulos/provedores/aplicacao/portas/provedor-numeros.porta';
import type { ProvedorRepositorio } from '../../src/modulos/provedores/aplicacao/portas/provedor.repositorio';
import type { RegistroProvedoresPorta } from '../../src/modulos/provedores/aplicacao/portas/registro-provedores.porta';
import type {
  EstatisticaProvedor,
  ResumoProvedorPeriodo,
  ResumoTentativasPedido,
  FiltroTentativas,
  TentativaComProvedor,
  TentativaRepositorio,
} from '../../src/modulos/provedores/aplicacao/portas/tentativa.repositorio';
import type { ValidadorConfiguracaoPorta } from '../../src/modulos/provedores/aplicacao/portas/validador-configuracao.porta';
import type { CodigoProvedor } from '../../src/modulos/provedores/dominio/codigo-provedor';
import type { CotacaoDolar } from '../../src/modulos/provedores/dominio/cotacao-dolar';
import {
  Provedor,
  type PropsProvedor,
} from '../../src/modulos/provedores/dominio/provedor.entidade';
import type { TaxaEntrega } from '../../src/modulos/provedores/dominio/taxa-entrega';
import {
  type PropsTentativa,
  type StatusTentativa,
  Tentativa,
} from '../../src/modulos/provedores/dominio/tentativa.entidade';

/** Instante fixo dos testes do módulo provedores. */
export const AGORA = new Date('2026-12-03T12:00:00.000Z');

export class RelogioFalso implements Relogio {
  constructor(public atual: Date = AGORA) {}

  agora(): Date {
    return this.atual;
  }

  avancarSegundos(segundos: number): void {
    this.atual = new Date(this.atual.getTime() + segundos * 1000);
  }
}

export class GeradorIdSequencial implements GeradorId {
  private contador = 0;

  gerar(): string {
    this.contador += 1;
    return `00000000-0000-7000-8000-${String(this.contador).padStart(12, '0')}`;
  }
}

/** Transação em memória: `aposConfirmar` roda quando a transação mais externa termina bem. */
export class TransacaoFalsa implements GerenciadorTransacao {
  private profundidade = 0;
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

  /** Com `chave`, uma ação pendente de mesma chave é trocada pela nova (como a `TransacaoPrisma`). */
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

export class AuditoriaMemoria implements RegistradorAuditoria {
  readonly entradas: EntradaAuditoria[] = [];

  registrar(entrada: EntradaAuditoria): Promise<void> {
    this.entradas.push(entrada);
    return Promise.resolve();
  }
}

export class PublicadorMemoria implements PublicadorEventos {
  readonly eventos: EventoDominio[] = [];

  publicar(...eventos: EventoDominio[]): void {
    this.eventos.push(...eventos);
  }
}

export class NotificadorMemoria implements NotificadorPlataformaPorta {
  readonly avisos: NotificacaoPlataforma[] = [];

  notificarSuperAdmins(notificacao: NotificacaoPlataforma): Promise<void> {
    this.avisos.push(notificacao);
    return Promise.resolve();
  }
}

/** Cifrador reversível sem criptografia: `cifrado(<contexto>)<texto>`. */
export class CifradorFalso implements Cifrador {
  cifrar(texto: string, contexto = ''): string {
    return `cifrado(${contexto})${texto}`;
  }

  decifrar(cifrado: string, contexto = ''): string {
    const prefixo = `cifrado(${contexto})`;
    if (!cifrado.startsWith(prefixo)) throw new Error('contexto errado');
    return cifrado.slice(prefixo.length);
  }
}

export class LimitadorFalso implements LimitadorRequisicoes {
  permitido = true;
  readonly chaves: string[] = [];

  consumir(chave: string): Promise<ResultadoLimite> {
    this.chaves.push(chave);
    return Promise.resolve({
      permitido: this.permitido,
      restante: this.permitido ? 1 : 0,
      reiniciaEmSegundos: 30,
    });
  }
}

export function opcoesProvedores(mudancas: Partial<OpcoesProvedores> = {}): OpcoesProvedores {
  return {
    producao: false,
    apiUrl: 'http://localhost:3399/',
    ofertasTtlSegundos: 120,
    saldoAlertaCentavos: 5000n,
    falhasParaRetirada: 5,
    retiradaSegundos: 600,
    webhookToleranciaSegundos: 300,
    taxaEntregaDias: 7,
    amostraMinima: 20,
    taxaPadraoPercentual: 70,
    cotacaoInicial: { valor: '5.430000', data: '2026-12-02' },
    cotacaoDiasAviso: 7,
    retencaoCodigoDias: 30,
    repeticaoSegundos: 30,
    ...mudancas,
  };
}

export function capacidades(mudancas: Partial<CapacidadesProvedor> = {}): CapacidadesProvedor {
  return {
    suportaNovoSms: true,
    suportaPremium: false,
    recebeWebhook: false,
    cancelamentoMinimoSegundos: 120,
    janelaMaximaSegundos: 1200,
    intervaloConsultaSegundos: 5,
    moeda: 'BRL',
    custoNovoSmsPercentual: 10,
    limiteConsultasPorMinuto: null,
    ...mudancas,
  };
}

/** Linha de provedor ativo com credencial (mudanças sobrescrevem os campos). */
export function provedor(codigo: CodigoProvedor, mudancas: Partial<PropsProvedor> = {}): Provedor {
  const base = Provedor.criar({
    id: `prov-${codigo.toLowerCase()}`,
    codigo,
    configuracao: {},
    agora: AGORA,
  });
  return Provedor.reconstituir({
    ...base.dados,
    ativo: true,
    credencialCifrada: `cifrado(provedores:credencial:${codigo})chave-${codigo}`,
    ...mudancas,
  });
}

/** Tentativa com número, aguardando código (mudanças sobrescrevem os campos). */
export function tentativa(mudancas: Partial<PropsTentativa> = {}): Tentativa {
  const base = Tentativa.iniciarCompra({
    id: 'tent-1',
    pedidoId: 'pedido-1',
    organizacaoId: 'org-1',
    provedorId: 'prov-sms24h',
    ordem: 1,
    premium: false,
    agora: AGORA,
  });
  base.registrarNumero(
    {
      referenciaExterna: 'ref-1',
      numeroTelefone: '+5511999990000',
      operadora: null,
      custo: Dinheiro.deCentavos(300n),
      custoBrl: Dinheiro.deCentavos(300n),
      cotacaoMicro: null,
      cancelamentoMinimoSegundos: 120,
      janelaMaximaSegundos: 1200,
    },
    AGORA,
  );
  return Tentativa.reconstituir({ ...base.dados, ...mudancas });
}

export class ProvedorRepositorioMemoria implements ProvedorRepositorio {
  readonly linhas = new Map<string, Provedor>();

  constructor(...provedores: Provedor[]) {
    for (const item of provedores) this.linhas.set(item.id, item);
  }

  listar(): Promise<Provedor[]> {
    return Promise.resolve([...this.linhas.values()].map(copiarProvedor));
  }

  buscarPorCodigo(codigo: CodigoProvedor): Promise<Provedor | null> {
    const achado = [...this.linhas.values()].find((item) => item.codigo === codigo);
    return Promise.resolve(achado === undefined ? null : copiarProvedor(achado));
  }

  buscarPorId(id: string): Promise<Provedor | null> {
    const achado = this.linhas.get(id);
    return Promise.resolve(achado === undefined ? null : copiarProvedor(achado));
  }

  bloquearPorId(id: string): Promise<Provedor | null> {
    return this.buscarPorId(id);
  }

  bloquearPorCodigo(codigo: CodigoProvedor): Promise<Provedor | null> {
    return this.buscarPorCodigo(codigo);
  }

  salvar(item: Provedor): Promise<void> {
    this.linhas.set(item.id, copiarProvedor(item));
    return Promise.resolve();
  }

  porCodigo(codigo: CodigoProvedor): Provedor {
    const achado = [...this.linhas.values()].find((item) => item.codigo === codigo);
    if (achado === undefined) throw new Error(`sem provedor ${codigo}`);
    return achado;
  }
}

function copiarProvedor(item: Provedor): Provedor {
  return Provedor.reconstituir({ ...item.dados });
}

function copiarTentativa(item: Tentativa): Tentativa {
  return Tentativa.reconstituir({ ...item.dados });
}

export class TentativaRepositorioMemoria implements TentativaRepositorio {
  readonly linhas = new Map<string, Tentativa>();
  estatisticas = new Map<string, EstatisticaProvedor>();
  codigosPorProvedor = new Map<string, CodigoProvedor>();
  ultimoFiltro: FiltroTentativas | null = null;
  ultimoLimiteLimpeza: Date | null = null;

  constructor(...tentativas: Tentativa[]) {
    for (const item of tentativas) this.linhas.set(item.id, item);
  }

  inserir(item: Tentativa): Promise<void> {
    this.linhas.set(item.id, copiarTentativa(item));
    return Promise.resolve();
  }

  salvar(item: Tentativa): Promise<void> {
    this.linhas.set(item.id, copiarTentativa(item));
    return Promise.resolve();
  }

  buscarPorId(id: string): Promise<Tentativa | null> {
    const achada = this.linhas.get(id);
    return Promise.resolve(achada === undefined ? null : copiarTentativa(achada));
  }

  bloquearPorId(id: string): Promise<Tentativa | null> {
    return this.buscarPorId(id);
  }

  buscarPorReferencia(provedorId: string, referenciaExterna: string): Promise<Tentativa | null> {
    const achada = [...this.linhas.values()].find(
      (item) =>
        item.dados.provedorId === provedorId && item.dados.referenciaExterna === referenciaExterna,
    );
    return Promise.resolve(achada === undefined ? null : copiarTentativa(achada));
  }

  listarDoPedido(pedidoId: string): Promise<Tentativa[]> {
    return Promise.resolve(
      [...this.linhas.values()]
        .filter((item) => item.dados.pedidoId === pedidoId)
        .sort((a, b) => a.dados.ordem - b.dados.ordem)
        .map(copiarTentativa),
    );
  }

  provedoresUsadosComNumero(pedidoId: string): Promise<string[]> {
    return Promise.resolve([
      ...new Set(
        [...this.linhas.values()]
          .filter((item) => item.dados.pedidoId === pedidoId && item.dados.numeroTelefone !== null)
          .map((item) => item.dados.provedorId),
      ),
    ]);
  }

  estatisticasDesde(): Promise<Map<string, EstatisticaProvedor>> {
    return Promise.resolve(this.estatisticas);
  }

  listar(filtro: FiltroTentativas): Promise<{ itens: TentativaComProvedor[]; total: number }> {
    this.ultimoFiltro = filtro;
    const itens = [...this.linhas.values()].map((item) => ({
      tentativa: copiarTentativa(item),
      provedor: this.codigosPorProvedor.get(item.dados.provedorId) ?? 'SMS24H',
    }));
    return Promise.resolve({ itens, total: itens.length });
  }

  custosPorPedidos(pedidoIds: readonly string[]): Promise<Map<string, bigint>> {
    const custos = new Map<string, bigint>();
    for (const item of this.linhas.values()) {
      const { pedidoId } = item.dados;
      if (!pedidoIds.includes(pedidoId)) continue;
      custos.set(pedidoId, (custos.get(pedidoId) ?? 0n) + custoCobrado(item));
    }
    return Promise.resolve(custos);
  }

  resumirPorProvedor(inicio: Date, fim: Date): Promise<Map<string, ResumoProvedorPeriodo>> {
    const resumos = new Map<string, ResumoProvedorPeriodo>();
    for (const item of this.linhas.values()) {
      const dados = item.dados;
      if (dados.numeroObtidoEm === null || dados.criadoEm < inicio || dados.criadoEm >= fim) {
        continue;
      }
      const atual = resumos.get(dados.provedorId) ?? {
        tentativas: 0,
        sucessos: 0,
        segundosAteCodigo: 0,
        custoBrlCentavos: 0n,
      };
      const comCodigo = dados.codigoRecebidoEm !== null;
      const semCodigo =
        !comCodigo &&
        dados.status === 'CANCELADA' &&
        dados.motivoEncerramento !== null &&
        dados.motivoEncerramento !== 'CLIENTE';
      resumos.set(dados.provedorId, {
        tentativas: atual.tentativas + (comCodigo || semCodigo ? 1 : 0),
        sucessos: atual.sucessos + (comCodigo ? 1 : 0),
        segundosAteCodigo:
          atual.segundosAteCodigo +
          (dados.codigoRecebidoEm === null
            ? 0
            : Math.floor(
                (dados.codigoRecebidoEm.getTime() - dados.numeroObtidoEm.getTime()) / 1000,
              )),
        custoBrlCentavos: atual.custoBrlCentavos + custoCobrado(item),
      });
    }
    return Promise.resolve(resumos);
  }

  resumirPorPedidos(pedidoIds: readonly string[]): Promise<Map<string, ResumoTentativasPedido>> {
    const resumos = new Map<string, ResumoTentativasPedido>();
    const ordenadas = [...this.linhas.values()]
      .filter((item) => pedidoIds.includes(item.dados.pedidoId))
      .sort((a, b) => a.dados.ordem - b.dados.ordem);
    for (const item of ordenadas) {
      const dados = item.dados;
      const anterior = resumos.get(dados.pedidoId);
      resumos.set(dados.pedidoId, {
        tentativas: (anterior?.tentativas ?? 0) + 1,
        custoBrlCentavos: (anterior?.custoBrlCentavos ?? 0n) + custoCobrado(item),
        provedorFinalId: dados.provedorId,
      });
    }
    return Promise.resolve(resumos);
  }

  listarEmAndamento(status: readonly StatusTentativa[], limite: number): Promise<Tentativa[]> {
    return Promise.resolve(
      [...this.linhas.values()]
        .filter((item) => status.includes(item.status))
        .slice(0, limite)
        .map(copiarTentativa),
    );
  }

  apagarCodigosAntigos(limite: Date): Promise<number> {
    this.ultimoLimiteLimpeza = limite;
    return Promise.resolve(2);
  }

  obter(id: string): Tentativa {
    const achada = this.linhas.get(id);
    if (achada === undefined) throw new Error(`sem tentativa ${id}`);
    return achada;
  }
}

export class CotacaoRepositorioMemoria implements CotacaoRepositorio {
  readonly inseridas: NovaCotacao[] = [];

  constructor(private registrada: CotacaoDolar | null = null) {}

  vigente(): Promise<CotacaoDolar | null> {
    return Promise.resolve(this.registrada);
  }

  inserir(nova: NovaCotacao): Promise<void> {
    this.inseridas.push(nova);
    this.registrada = nova.cotacao;
    return Promise.resolve();
  }
}

export class CacheOfertasMemoria implements CacheOfertasPorta {
  readonly ofertas = new Map<CodigoProvedor, OfertaEmCache>();
  readonly taxas = new Map<CodigoProvedor, TaxaEntrega>();
  readonly ttls: number[] = [];

  gravarOferta(codigo: CodigoProvedor, oferta: OfertaEmCache, ttl: number): Promise<void> {
    this.ofertas.set(codigo, oferta);
    this.ttls.push(ttl);
    return Promise.resolve();
  }

  gravarTaxa(codigo: CodigoProvedor, taxa: TaxaEntrega, ttl: number): Promise<void> {
    this.taxas.set(codigo, taxa);
    this.ttls.push(ttl);
    return Promise.resolve();
  }

  lerOfertas(codigos: readonly CodigoProvedor[]): Promise<Map<CodigoProvedor, OfertaEmCache>> {
    return Promise.resolve(
      new Map([...this.ofertas].filter(([codigo]) => codigos.includes(codigo))),
    );
  }

  lerTaxas(codigos: readonly CodigoProvedor[]): Promise<Map<CodigoProvedor, TaxaEntrega>> {
    return Promise.resolve(new Map([...this.taxas].filter(([codigo]) => codigos.includes(codigo))));
  }
}

/** Como no repositório: sem código, o fornecedor não cobrou. */
function custoCobrado({ dados }: Tentativa): bigint {
  return dados.codigoRecebidoEm === null
    ? 0n
    : (dados.custoBrlCentavos ?? 0n) + dados.custoAdicionalBrlCentavos;
}

/** Oferta em cache em reais (mudanças sobrescrevem os campos). */
export function oferta(mudancas: Partial<OfertaEmCache> = {}): OfertaEmCache {
  return {
    disponivel: true,
    quantidade: 10,
    custoCentavos: 300n,
    moeda: 'BRL',
    custoBrlCentavos: 300n,
    custoPremiumCentavos: null,
    custoPremiumBrlCentavos: null,
    cotacaoMicro: null,
    atualizadaEm: AGORA,
    ...mudancas,
  };
}

export interface ChamadaAgendador {
  tipo: 'consulta' | 'webhook' | 'cancelamento' | 'conclusao';
  tentativaId: string;
  atrasoMs?: number;
  sequencia?: number;
  entrega?: string;
  motivo?: string;
}

export class AgendadorMemoria implements AgendadorTentativasPorta {
  readonly chamadas: ChamadaAgendador[] = [];
  readonly comJob: Record<'consulta' | 'cancelamento' | 'conclusao', Set<string>> = {
    consulta: new Set(),
    cancelamento: new Set(),
    conclusao: new Set(),
  };

  agendarConsulta(tentativaId: string, atrasoMs: number, sequencia: number): Promise<void> {
    this.chamadas.push({ tipo: 'consulta', tentativaId, atrasoMs, sequencia });
    return Promise.resolve();
  }

  agendarConsultaWebhook(tentativaId: string, entrega: string): Promise<void> {
    this.chamadas.push({ tipo: 'webhook', tentativaId, entrega });
    return Promise.resolve();
  }

  agendarCancelamento(tentativaId: string, motivo: string, atrasoMs: number): Promise<void> {
    this.chamadas.push({ tipo: 'cancelamento', tentativaId, motivo, atrasoMs });
    return Promise.resolve();
  }

  agendarConclusao(tentativaId: string, atrasoMs: number): Promise<void> {
    this.chamadas.push({ tipo: 'conclusao', tentativaId, atrasoMs });
    return Promise.resolve();
  }

  tentativasComJob(tipo: 'consulta' | 'cancelamento' | 'conclusao'): Promise<Set<string>> {
    return Promise.resolve(this.comJob[tipo]);
  }
}

export class AgendadorSaldoMemoria implements AgendadorSaldoPorta {
  readonly solicitados: CodigoProvedor[] = [];

  solicitarAtualizacao(codigo: CodigoProvedor): Promise<void> {
    this.solicitados.push(codigo);
    return Promise.resolve();
  }
}

export class DeduplicadorMemoria implements DeduplicadorWebhookPorta {
  readonly vistas = new Set<string>();

  marcarSeNova(chave: string): Promise<boolean> {
    if (this.vistas.has(chave)) return Promise.resolve(false);
    this.vistas.add(chave);
    return Promise.resolve(true);
  }
}

/** Validador simples: junta as mudanças; `invalido: true` recusa. */
export class ValidadorFalso implements ValidadorConfiguracaoPorta {
  completa = true;

  normalizar(
    codigo: CodigoProvedor,
    atual: Record<string, unknown>,
    mudancas: Record<string, unknown>,
  ): Record<string, unknown> {
    return { protocolo: codigo, ...atual, ...mudancas };
  }

  completaParaAtivar(): boolean {
    return this.completa;
  }
}

type Resposta<T> = T | Error | (() => Promise<T>);

function responder<T>(resposta: Resposta<T>): Promise<T> {
  if (resposta instanceof Error) return Promise.reject(resposta);
  if (typeof resposta === 'function') return (resposta as () => Promise<T>)();
  return Promise.resolve(resposta);
}

/** Adaptador programável: cada operação devolve o valor (ou rejeita com o erro) configurado. */
export class AdaptadorFalso implements ProvedorNumerosPorta {
  caps: CapacidadesProvedor;
  oferta: Resposta<OfertaConsultada> = {
    disponivel: true,
    quantidade: 5,
    custo: Dinheiro.deCentavos(300n),
    custoPremium: null,
    taxaDeclarada: null,
  };
  compra: Resposta<NumeroComprado> = {
    referenciaExterna: 'ref-1',
    numeroTelefone: '+5511999990000',
    operadora: 'vivo',
    custo: null,
  };
  estado: Resposta<EstadoConsultado> = { tipo: 'AGUARDANDO_CODIGO' };
  novoSms: Resposta<undefined> = undefined;
  conclusao: Resposta<undefined> = undefined;
  cancelamento: Resposta<ResultadoCancelamentoProvedor> = 'CANCELADA';
  saldo: Resposta<Dinheiro> = Dinheiro.deCentavos(100_000n);
  readonly compras: CompraNumero[] = [];
  readonly operacoes: string[] = [];

  constructor(
    readonly codigo: CodigoProvedor,
    caps: Partial<CapacidadesProvedor> = {},
  ) {
    this.caps = capacidades(caps);
  }

  capacidades(): CapacidadesProvedor {
    return this.caps;
  }

  consultarOferta(): Promise<OfertaConsultada> {
    this.operacoes.push('oferta');
    return responder(this.oferta);
  }

  comprarNumero(compra: CompraNumero): Promise<NumeroComprado> {
    this.operacoes.push('compra');
    this.compras.push(compra);
    return responder(this.compra);
  }

  consultarEstado(): Promise<EstadoConsultado> {
    this.operacoes.push('estado');
    return responder(this.estado);
  }

  pedirNovoSms(): Promise<void> {
    this.operacoes.push('novo_sms');
    return responder(this.novoSms);
  }

  concluir(): Promise<void> {
    this.operacoes.push('concluir');
    return responder(this.conclusao);
  }

  cancelar(): Promise<ResultadoCancelamentoProvedor> {
    this.operacoes.push('cancelar');
    return responder(this.cancelamento);
  }

  consultarSaldo(): Promise<Dinheiro> {
    this.operacoes.push('saldo');
    return responder(this.saldo);
  }
}

export class RegistroFalso implements RegistroProvedoresPorta {
  readonly adaptadores = new Map<CodigoProvedor, AdaptadorFalso>();
  producao = false;

  constructor(...adaptadores: AdaptadorFalso[]) {
    for (const item of adaptadores) this.adaptadores.set(item.codigo, item);
  }

  disponivelNoAmbiente(codigo: CodigoProvedor): boolean {
    return !(this.producao && codigo === 'SIMULADO');
  }

  adaptadorPara(item: Provedor): ProvedorNumerosPorta {
    return this.adaptador(item.codigo);
  }

  capacidadesDe(codigo: CodigoProvedor): CapacidadesProvedor {
    return this.adaptadores.get(codigo)?.capacidades() ?? capacidades({ suportaNovoSms: false });
  }

  adaptador(codigo: CodigoProvedor): AdaptadorFalso {
    let achado = this.adaptadores.get(codigo);
    if (achado === undefined) {
      achado = new AdaptadorFalso(codigo);
      this.adaptadores.set(codigo, achado);
    }
    return achado;
  }
}
