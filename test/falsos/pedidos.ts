import type { PinoLogger } from 'nestjs-pino';
import type { Relogio } from '../../src/compartilhado/aplicacao/relogio.porta';
import { Dinheiro } from '../../src/compartilhado/dominio/dinheiro';
import { ErroDominio } from '../../src/compartilhado/dominio/erro-dominio';
import { AplicarNumeroPedido } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/aplicar-numero-pedido';
import { CancelarPedidoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/cancelar-pedido.caso-de-uso';
import { ConsultaPedidos } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/consulta-pedidos';
import { ConsultarPedidoInternoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/consultar-pedido-interno.caso-de-uso';
import { ConsultarPrecosCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/consultar-precos.caso-de-uso';
import { CriarPedidoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { DefinirPrecoNivelCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/definir-preco-nivel.caso-de-uso';
import { EncerrarTentativaPedidoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/encerrar-tentativa-pedido.caso-de-uso';
import { ConsultarEstornoPedidoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/consultar-estorno-pedido.caso-de-uso';
import { ContarPedidosEmAndamentoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/contar-pedidos-em-andamento.caso-de-uso';
import { EstornarPedidoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/estornar-pedido.caso-de-uso';
import { ListarPrecosNiveisCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/listar-precos-niveis.caso-de-uso';
import { ObterPedidoPlataformaCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/obter-pedido-plataforma.caso-de-uso';
import { ResumirPedidosPeriodoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/resumir-pedidos-periodo.caso-de-uso';
import { ExpirarPedidoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/expirar-pedido.caso-de-uso';
import { LimparCodigosPedidosCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/limpar-codigos-pedidos.caso-de-uso';
import { ListarPedidosPlataformaCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/listar-pedidos-plataforma.caso-de-uso';
import { ListarPedidosCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/listar-pedidos.caso-de-uso';
import { ObterPedidoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/obter-pedido.caso-de-uso';
import { MontadorPedidos } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/pedido-visao';
import { RegistrarCodigoPedidoCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/registrar-codigo-pedido.caso-de-uso';
import { RegistrosPedido } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/registros-pedido';
import { SolicitarNovoSmsCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/solicitar-novo-sms.caso-de-uso';
import { VarrerPedidosCasoDeUso } from '../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pedidos.caso-de-uso';
import type { OpcoesPedidos } from '../../src/modulos/pedidos/aplicacao/opcoes-pedidos';
import type { AgendadorPedidosPorta } from '../../src/modulos/pedidos/aplicacao/portas/agendador-pedidos.porta';
import type {
  AtivacaoWabaPorta,
  PreparacaoAtivacaoWaba,
} from '../../src/modulos/pedidos/aplicacao/portas/ativacao-waba.porta';
import type {
  CarteiraPedidosPorta,
  EstornoCarteira,
  MovimentoPedido,
} from '../../src/modulos/pedidos/aplicacao/portas/carteira.porta';
import type { EventoPedidoRepositorio } from '../../src/modulos/pedidos/aplicacao/portas/evento-pedido.repositorio';
import type {
  NotificacaoPedido,
  NotificadorPedidosPorta,
} from '../../src/modulos/pedidos/aplicacao/portas/notificador.porta';
import type {
  MotivoCancelamentoNumero,
  NumeroObtido,
  NumerosPorta,
  ResultadoCancelamentoNumero,
  SolicitacaoNumero,
  TentativaNumero,
} from '../../src/modulos/pedidos/aplicacao/portas/numeros.porta';
import type {
  ContagemPorStatus,
  FiltroPedidos,
  PaginaPedidos,
  PedidoRepositorio,
} from '../../src/modulos/pedidos/aplicacao/portas/pedido.repositorio';
import type { PrecoNivelRepositorio } from '../../src/modulos/pedidos/aplicacao/portas/preco-nivel.repositorio';
import type { UsuariosPedidosPorta } from '../../src/modulos/pedidos/aplicacao/portas/usuarios.porta';
import type { EventoPedido } from '../../src/modulos/pedidos/dominio/evento-pedido';
import type { NivelPedido } from '../../src/modulos/pedidos/dominio/nivel';
import { Pedido, type PropsPedido } from '../../src/modulos/pedidos/dominio/pedido.entidade';
import type { PrecoNivel } from '../../src/modulos/pedidos/dominio/preco-nivel';
import { loggerFalso } from './identidade';
import { HubTempoRealFalso } from './organizacoes';
import {
  AuditoriaMemoria,
  GeradorIdSequencial,
  PublicadorMemoria,
  RelogioFalso,
  TransacaoFalsa,
} from './provedores.falsos';

export const ORGANIZACAO_ID = '0193a3f2-0000-7000-8000-00000000000a';
export const OUTRA_ORGANIZACAO_ID = '0193a3f2-0000-7000-8000-00000000000b';
export const USUARIO_ID = '0193a3f2-0000-7000-8000-00000000000c';
export const SUPER_ADMIN_ID = '0193a3f2-0000-7000-8000-00000000000d';

export function opcoesPedidos(mudancas: Partial<OpcoesPedidos> = {}): OpcoesPedidos {
  return {
    janelaSegundos: 1200,
    tentativasPorNivel: { BRONZE: 1, SILVER: 2, GOLD: 3 },
    limiteEmAndamento: 30,
    orcamentoObterNumeroMs: 10_000,
    tempoMinimoTentativaSegundos: 120,
    novoSmsIntervaloSegundos: 60,
    retencaoCodigoDias: 30,
    varreduraIntervaloSegundos: 60,
    ...mudancas,
  };
}

/** Repositório em memória: cada leitura devolve uma cópia nova, como o banco. */
export class PedidosMemoria implements PedidoRepositorio {
  readonly linhas = new Map<string, PropsPedido>();
  bloqueios: string[] = [];
  apagados: { limite: Date; agora: Date } | null = null;
  ultimoFiltro: FiltroPedidos | null = null;

  inserir(pedido: Pedido): Promise<void> {
    if (this.linhas.has(pedido.id)) throw new Error('pedido duplicado');
    this.linhas.set(pedido.id, pedido.paraProps());
    return Promise.resolve();
  }

  salvar(pedido: Pedido): Promise<void> {
    this.linhas.set(pedido.id, pedido.paraProps());
    return Promise.resolve();
  }

  buscarPorId(id: string): Promise<Pedido | null> {
    const props = this.linhas.get(id);
    return Promise.resolve(props === undefined ? null : Pedido.reconstituir({ ...props }));
  }

  bloquearPorId(id: string): Promise<Pedido | null> {
    this.bloqueios.push(id);
    return this.buscarPorId(id);
  }

  contarEmAndamento(organizacaoId: string): Promise<number> {
    return Promise.resolve(
      this.todos().filter(
        (pedido) =>
          pedido.organizacaoId === organizacaoId &&
          (pedido.status === 'CRIADO' || pedido.status === 'AGUARDANDO_CODIGO'),
      ).length,
    );
  }

  listar(filtro: FiltroPedidos): Promise<PaginaPedidos> {
    this.ultimoFiltro = filtro;
    const itens = this.todos()
      .filter(
        (pedido) => filtro.organizacaoId === null || pedido.organizacaoId === filtro.organizacaoId,
      )
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime());
    const inicio = (filtro.pagina - 1) * filtro.tamanho;
    return Promise.resolve({
      itens: itens
        .slice(inicio, inicio + filtro.tamanho)
        .map((props) => Pedido.reconstituir(props)),
      total: itens.length,
    });
  }

  contarPorStatus(inicio: Date, fim: Date): Promise<ContagemPorStatus> {
    const contagem: ContagemPorStatus = {};
    for (const pedido of this.todos()) {
      if (pedido.criadoEm >= inicio && pedido.criadoEm < fim) {
        contagem[pedido.status] = (contagem[pedido.status] ?? 0) + 1;
      }
    }
    return Promise.resolve(contagem);
  }

  criadosAntesDe(instante: Date): Promise<Pedido[]> {
    return this.filtrar((p) => p.status === 'CRIADO' && p.criadoEm < instante);
  }

  aguardandoCodigo(): Promise<Pedido[]> {
    return this.filtrar((p) => p.status === 'AGUARDANDO_CODIGO');
  }

  aguardandoComPrazoVencido(instante: Date): Promise<Pedido[]> {
    return this.filtrar(
      (p) =>
        p.status === 'AGUARDANDO_CODIGO' &&
        ((p.tentativaPrazoEm !== null && p.tentativaPrazoEm < instante) ||
          p.janelaExpiraEm < instante),
    );
  }

  comCodigoEJanelaVencida(instante: Date): Promise<Pedido[]> {
    return this.filtrar((p) => p.status === 'CODIGO_RECEBIDO' && p.janelaExpiraEm < instante);
  }

  apagarCodigosRecebidosAntesDe(limite: Date, agora: Date): Promise<number> {
    this.apagados = { limite, agora };
    let total = 0;
    for (const props of this.linhas.values()) {
      if (props.codigoRecebido !== null && props.codigoRecebidoEm !== null) {
        if (props.codigoRecebidoEm < limite) {
          props.codigoRecebido = null;
          props.codigoApagadoEm = agora;
          total += 1;
        }
      }
    }
    return Promise.resolve(total);
  }

  props(id: string): PropsPedido {
    const props = this.linhas.get(id);
    if (props === undefined) throw new Error(`pedido ${id} não existe`);
    return props;
  }

  private todos(): PropsPedido[] {
    return [...this.linhas.values()];
  }

  private filtrar(condicao: (props: PropsPedido) => boolean): Promise<Pedido[]> {
    return Promise.resolve(
      this.todos()
        .filter(condicao)
        .map((props) => Pedido.reconstituir({ ...props })),
    );
  }
}

export class EventosPedidoMemoria implements EventoPedidoRepositorio {
  readonly eventos: EventoPedido[] = [];

  inserir(eventos: readonly EventoPedido[]): Promise<void> {
    this.eventos.push(...eventos);
    return Promise.resolve();
  }

  listarDoPedido(pedidoId: string): Promise<EventoPedido[]> {
    return Promise.resolve(this.eventos.filter((evento) => evento.pedidoId === pedidoId));
  }

  tipos(pedidoId: string): string[] {
    return this.eventos.filter((evento) => evento.pedidoId === pedidoId).map((e) => e.tipo);
  }
}

export class PrecosMemoria implements PrecoNivelRepositorio {
  readonly precos = new Map<NivelPedido, PrecoNivel>();

  definir(nivel: NivelPedido, centavos: bigint | null): void {
    this.precos.set(nivel, {
      nivel,
      preco: centavos === null ? null : Dinheiro.deCentavos(centavos),
      atualizadoPorUsuarioId: null,
      atualizadoEm: new Date(0),
    });
  }

  listar(): Promise<PrecoNivel[]> {
    return Promise.resolve([...this.precos.values()]);
  }

  buscar(nivel: NivelPedido): Promise<PrecoNivel | null> {
    return Promise.resolve(this.precos.get(nivel) ?? null);
  }

  salvar(preco: PrecoNivel): Promise<void> {
    this.precos.set(preco.nivel, preco);
    return Promise.resolve();
  }
}

/**
 * Provedores (005) falsos: cada compra cria uma tentativa `AGUARDANDO_CODIGO`; `proximos`
 * define o resultado das próximas compras (`null` = sem número).
 */
export class NumerosFalsos implements NumerosPorta {
  readonly tentativas = new Map<string, TentativaNumero>();
  readonly solicitacoes: SolicitacaoNumero[] = [];
  readonly cancelamentos: { tentativaId: string; motivo: MotivoCancelamentoNumero }[] = [];
  readonly conclusoes: string[] = [];
  readonly novosSms: string[] = [];
  readonly consultasDisponibilidade: {
    precos: Partial<Record<NivelPedido, bigint>>;
    pedidoId?: string;
  }[] = [];
  proximos: ('NUMERO' | null)[] = [];
  disponivel: Record<NivelPedido, boolean> = { BRONZE: true, SILVER: true, GOLD: true };
  resultadoCancelamento: ResultadoCancelamentoNumero = 'CANCELADA';
  erroNovoSms: Error | null = null;
  erroSolicitar: Error | null = null;
  prazoProvedorSegundos = 1200;
  private contador = 0;

  constructor(private readonly relogio: Relogio) {}

  solicitar(solicitacao: SolicitacaoNumero): Promise<NumeroObtido | null> {
    this.solicitacoes.push(solicitacao);
    if (this.erroSolicitar !== null) return Promise.reject(this.erroSolicitar);
    const proximo = this.proximos.length > 0 ? this.proximos.shift() : 'NUMERO';
    if (proximo === null) return Promise.resolve(null);
    this.contador += 1;
    const agora = this.relogio.agora();
    const tentativa: TentativaNumero = {
      // UUID previsível: a coluna `pedidos.tentativa_atual_id` é `uuid` (integração).
      id: `00000000-0000-4000-8000-${String(this.contador).padStart(12, '0')}`,
      pedidoId: solicitacao.pedidoId,
      ordem: solicitacao.ordemTentativa,
      status: 'AGUARDANDO_CODIGO',
      numeroTelefone: `+55119884273${String(this.contador).padStart(2, '0')}`,
      codigo: null,
      codigoRecebidoEm: null,
      cancelavelApos: new Date(agora.getTime() + 120_000),
      prazoMaximoProvedorEm: new Date(agora.getTime() + this.prazoProvedorSegundos * 1000),
      suportaNovoSms: true,
    };
    this.tentativas.set(tentativa.id, tentativa);
    return Promise.resolve({
      tentativaId: tentativa.id,
      numeroTelefone: tentativa.numeroTelefone ?? '',
      ordem: tentativa.ordem,
      cancelavelApos: tentativa.cancelavelApos ?? agora,
      prazoMaximoProvedorEm: tentativa.prazoMaximoProvedorEm ?? agora,
      suportaNovoSms: true,
    });
  }

  cancelar(
    tentativaId: string,
    motivo: MotivoCancelamentoNumero,
  ): Promise<ResultadoCancelamentoNumero> {
    this.cancelamentos.push({ tentativaId, motivo });
    if (this.tentativa(tentativaId).codigo !== null) return Promise.resolve('CODIGO_JA_RECEBIDO');
    this.mudar(tentativaId, { status: 'CANCELADA' });
    return Promise.resolve(this.resultadoCancelamento);
  }

  concluir(tentativaId: string): Promise<void> {
    this.conclusoes.push(tentativaId);
    return Promise.resolve();
  }

  pedirNovoSms(tentativaId: string): Promise<void> {
    if (this.erroNovoSms !== null) return Promise.reject(this.erroNovoSms);
    this.novosSms.push(tentativaId);
    return Promise.resolve();
  }

  consultarTentativa(tentativaId: string): Promise<TentativaNumero> {
    return Promise.resolve({ ...this.tentativa(tentativaId) });
  }

  listarTentativas(pedidoId: string): Promise<TentativaNumero[]> {
    return Promise.resolve(
      [...this.tentativas.values()].filter((tentativa) => tentativa.pedidoId === pedidoId),
    );
  }

  disponibilidade(
    precos: Partial<Record<NivelPedido, bigint>>,
    pedidoId?: string,
  ): Promise<Record<NivelPedido, boolean>> {
    this.consultasDisponibilidade.push(pedidoId === undefined ? { precos } : { precos, pedidoId });
    return Promise.resolve({ ...this.disponivel });
  }

  entregarCodigo(tentativaId: string, codigo: string, em = this.relogio.agora()): void {
    this.mudar(tentativaId, { codigo, codigoRecebidoEm: em, status: 'CODIGO_RECEBIDO' });
  }

  mudar(tentativaId: string, mudancas: Partial<TentativaNumero>): void {
    this.tentativas.set(tentativaId, { ...this.tentativa(tentativaId), ...mudancas });
  }

  tentativa(tentativaId: string): TentativaNumero {
    const tentativa = this.tentativas.get(tentativaId);
    if (tentativa === undefined) {
      throw new ErroDominio({
        codigo: 'PROVEDORES_TENTATIVA_NAO_ENCONTRADA',
        tipo: 'NAO_ENCONTRADO',
        mensagemUsuario: 'Tentativa não encontrada.',
      });
    }
    return tentativa;
  }
}

export type TipoMovimentoCarteira = 'RESERVA' | 'CAPTURA' | 'LIBERACAO' | 'ESTORNO';

export class CarteiraPedidosFalsa implements CarteiraPedidosPorta {
  readonly movimentos: { tipo: TipoMovimentoCarteira; pedidoId: string; dados: unknown }[] = [];
  erroReservar: Error | null = null;

  reservar(movimento: MovimentoPedido & { valor: Dinheiro }): Promise<void> {
    if (this.erroReservar !== null) return Promise.reject(this.erroReservar);
    return this.registrar('RESERVA', movimento.pedidoId, movimento);
  }

  capturar(movimento: MovimentoPedido): Promise<void> {
    return this.registrar('CAPTURA', movimento.pedidoId, movimento);
  }

  liberar(movimento: MovimentoPedido): Promise<void> {
    return this.registrar('LIBERACAO', movimento.pedidoId, movimento);
  }

  async estornar(
    entrada: Parameters<CarteiraPedidosPorta['estornar']>[0],
  ): Promise<EstornoCarteira> {
    await this.registrar('ESTORNO', entrada.pedidoId, entrada);
    return {
      lancamentoId: `lancamento-${String(this.movimentos.length)}`,
      saldoDisponivel: Dinheiro.deCentavos(10_000n),
    };
  }

  tipos(pedidoId: string): TipoMovimentoCarteira[] {
    return this.movimentos.filter((m) => m.pedidoId === pedidoId).map((m) => m.tipo);
  }

  private registrar(tipo: TipoMovimentoCarteira, pedidoId: string, dados: unknown): Promise<void> {
    this.movimentos.push({ tipo, pedidoId, dados });
    return Promise.resolve();
  }
}

export class NotificadorPedidosMemoria implements NotificadorPedidosPorta {
  readonly notificacoes: NotificacaoPedido[] = [];

  notificar(notificacao: NotificacaoPedido): Promise<void> {
    this.notificacoes.push(notificacao);
    return Promise.resolve();
  }
}

export class UsuariosPedidosFalsos implements UsuariosPedidosPorta {
  readonly nomesPorId = new Map<string, string>([[USUARIO_ID, 'Maria Souza']]);

  nomes(ids: readonly string[]): Promise<Map<string, string>> {
    return Promise.resolve(
      new Map(
        ids.flatMap((id) => {
          const nome = this.nomesPorId.get(id);
          return nome === undefined ? [] : [[id, nome] as const];
        }),
      ),
    );
  }
}

export class AgendadorPedidosMemoria implements AgendadorPedidosPorta {
  readonly fins: { pedidoId: string; ordem: number; em: Date; final: boolean }[] = [];
  readonly expiracoes: { pedidoId: string; em: Date }[] = [];

  agendarFimTentativa(pedidoId: string, ordem: number, em: Date, final = false): Promise<void> {
    this.fins.push({ pedidoId, ordem, em, final });
    return Promise.resolve();
  }

  agendarExpiracao(pedidoId: string, em: Date): Promise<void> {
    this.expiracoes.push({ pedidoId, em });
    return Promise.resolve();
  }
}

export class AtivacaoWabaFalsa implements AtivacaoWabaPorta {
  readonly preparadas: PreparacaoAtivacaoWaba[] = [];
  erro: Error | null = null;

  preparar(entrada: PreparacaoAtivacaoWaba): Promise<void> {
    if (this.erro !== null) return Promise.reject(this.erro);
    this.preparadas.push(entrada);
    return Promise.resolve();
  }
}

/** Todos os casos de uso de pedidos ligados a falsos em memória. */
export function montarPedidos(mudancas: Partial<OpcoesPedidos> = {}) {
  const opcoes = opcoesPedidos(mudancas);
  const relogio = new RelogioFalso();
  const geradorId = new GeradorIdSequencial();
  const transacao = new TransacaoFalsa();
  const auditoria = new AuditoriaMemoria();
  const publicador = new PublicadorMemoria();
  const tempoReal = new HubTempoRealFalso();
  const pedidos = new PedidosMemoria();
  const eventos = new EventosPedidoMemoria();
  const precos = new PrecosMemoria();
  const numeros = new NumerosFalsos(relogio);
  const carteira = new CarteiraPedidosFalsa();
  const notificador = new NotificadorPedidosMemoria();
  const usuarios = new UsuariosPedidosFalsos();
  const agendador = new AgendadorPedidosMemoria();
  const ativacaoWaba = new AtivacaoWabaFalsa();
  const logger = loggerFalso() as unknown as PinoLogger;

  precos.definir('BRONZE', 900n);
  precos.definir('SILVER', 1300n);
  precos.definir('GOLD', 1900n);

  const registros = new RegistrosPedido(
    pedidos,
    eventos,
    publicador,
    tempoReal,
    transacao,
    geradorId,
  );
  const montador = new MontadorPedidos(eventos, usuarios, opcoes, relogio);
  const aplicarNumero = new AplicarNumeroPedido(
    pedidos,
    numeros,
    carteira,
    agendador,
    transacao,
    relogio,
    registros,
  );
  const registrarCodigo = new RegistrarCodigoPedidoCasoDeUso(
    pedidos,
    numeros,
    carteira,
    notificador,
    transacao,
    relogio,
    registros,
    logger,
  );
  const expirar = new ExpirarPedidoCasoDeUso(
    pedidos,
    numeros,
    carteira,
    notificador,
    transacao,
    relogio,
    registros,
    registrarCodigo,
  );
  const encerrar = new EncerrarTentativaPedidoCasoDeUso(
    pedidos,
    numeros,
    agendador,
    transacao,
    relogio,
    opcoes,
    registros,
    aplicarNumero,
    registrarCodigo,
    expirar,
  );
  const consulta = new ConsultaPedidos(pedidos, montador);

  return {
    opcoes,
    relogio,
    transacao,
    auditoria,
    publicador,
    tempoReal,
    pedidos,
    eventos,
    precos,
    numeros,
    carteira,
    notificador,
    usuarios,
    agendador,
    ativacaoWaba,
    registros,
    montador,
    aplicarNumero,
    registrarCodigo,
    expirar,
    encerrar,
    criar: new CriarPedidoCasoDeUso(
      pedidos,
      precos,
      numeros,
      carteira,
      ativacaoWaba,
      agendador,
      auditoria,
      transacao,
      geradorId,
      relogio,
      opcoes,
      registros,
      aplicarNumero,
      montador,
    ),
    cancelar: new CancelarPedidoCasoDeUso(
      pedidos,
      numeros,
      carteira,
      auditoria,
      transacao,
      relogio,
      registros,
      registrarCodigo,
      montador,
    ),
    novoSms: new SolicitarNovoSmsCasoDeUso(
      pedidos,
      numeros,
      transacao,
      relogio,
      opcoes,
      registros,
      montador,
    ),
    obter: new ObterPedidoCasoDeUso(pedidos, montador),
    listar: new ListarPedidosCasoDeUso(consulta),
    listarPlataforma: new ListarPedidosPlataformaCasoDeUso(consulta),
    interno: new ConsultarPedidoInternoCasoDeUso(pedidos),
    estornar: new EstornarPedidoCasoDeUso(
      pedidos,
      carteira,
      auditoria,
      transacao,
      relogio,
      registros,
      montador,
    ),
    obterPlataforma: new ObterPedidoPlataformaCasoDeUso(pedidos, montador),
    consultarEstorno: new ConsultarEstornoPedidoCasoDeUso(pedidos),
    resumirPeriodo: new ResumirPedidosPeriodoCasoDeUso(pedidos),
    contarEmAndamento: new ContarPedidosEmAndamentoCasoDeUso(pedidos),
    listarPrecos: new ListarPrecosNiveisCasoDeUso(precos),
    definirPreco: new DefinirPrecoNivelCasoDeUso(precos, auditoria, transacao, relogio),
    consultarPrecos: new ConsultarPrecosCasoDeUso(precos, numeros, opcoes),
    limpar: new LimparCodigosPedidosCasoDeUso(pedidos, relogio, opcoes),
    varrer: new VarrerPedidosCasoDeUso(
      pedidos,
      numeros,
      relogio,
      aplicarNumero,
      registrarCodigo,
      encerrar,
      expirar,
      logger,
    ),
  };
}

export type KitPedidos = ReturnType<typeof montarPedidos>;

/** Cria um pedido pelo caso de uso (com número, salvo `proximos` dizer o contrário). */
export async function criarPedido(
  kit: KitPedidos,
  nivel: NivelPedido = 'SILVER',
  chaveApiId: string | null = null,
) {
  return kit.criar.executar({
    organizacaoId: ORGANIZACAO_ID,
    usuarioId: USUARIO_ID,
    chaveApiId,
    nivel,
    aceiteVendaConcluida: true,
    ativacaoWaba: null,
    ip: '10.0.0.1',
    rastreio: 'req-1',
  });
}
