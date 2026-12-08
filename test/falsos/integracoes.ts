import { createHash, timingSafeEqual } from 'node:crypto';
import { Writable } from 'node:stream';
import { PinoLogger } from 'nestjs-pino';
import { AtualizarWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/atualizar-webhook.caso-de-uso';
import { AutenticarChaveApiCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/autenticar-chave-api.caso-de-uso';
import { CancelarPedidoPublicoCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/cancelar-pedido-publico.caso-de-uso';
import { ConsultarPrecosPublicosCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/consultar-precos-publicos.caso-de-uso';
import { ConsultarSaldoPublicoCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/consultar-saldo-publico.caso-de-uso';
import { CriarChaveApiCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/criar-chave-api.caso-de-uso';
import { CriarPedidoPublicoCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/criar-pedido-publico.caso-de-uso';
import { CriarWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/criar-webhook.caso-de-uso';
import { EntregarWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/entregar-webhook.caso-de-uso';
import { LimparEntregasAntigasCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/limpar-entregas-antigas.caso-de-uso';
import { ListarChavesApiCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/listar-chaves-api.caso-de-uso';
import { ListarEntregasWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/listar-entregas-webhook.caso-de-uso';
import { ListarPedidosPublicosCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/listar-pedidos-publicos.caso-de-uso';
import { ListarWebhooksCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/listar-webhooks.caso-de-uso';
import { ObterEntregaWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/obter-entrega-webhook.caso-de-uso';
import { ObterPedidoPublicoCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/obter-pedido-publico.caso-de-uso';
import { ObterWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/obter-webhook.caso-de-uso';
import { ReenviarEntregaWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/reenviar-entrega-webhook.caso-de-uso';
import { RegistrarEventoParaWebhooksCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/registrar-evento-para-webhooks.caso-de-uso';
import { RemoverWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/remover-webhook.caso-de-uso';
import { RevogarChaveApiCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/revogar-chave-api.caso-de-uso';
import { RotacionarSegredoWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/rotacionar-segredo-webhook.caso-de-uso';
import { SolicitarNovoSmsPublicoCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/solicitar-novo-sms-publico.caso-de-uso';
import { TestarWebhookCasoDeUso } from '../../src/modulos/integracoes/aplicacao/casos-de-uso/testar-webhook.caso-de-uso';
import {
  AuditoriaFalsa,
  CifradorFalso,
  GeradorIdSequencial,
  RelogioFalso,
  TransacaoFalsa,
} from './identidade';
import type {
  AutorChaveApi,
  FiltroPedidosPublicos,
  NivelPedidoPublico,
  PaginaPedidosPublicos,
  PedidoPublico,
  PrecoPublico,
  SaldoPublico,
} from '../../src/modulos/integracoes/aplicacao/contratos-publicos';
import type { OpcoesIntegracoes } from '../../src/modulos/integracoes/aplicacao/opcoes-integracoes';
import type { AcessoOrganizacaoPorta } from '../../src/modulos/integracoes/aplicacao/portas/acesso-organizacao.porta';
import type { AgendadorWebhooksPorta } from '../../src/modulos/integracoes/aplicacao/portas/agendador-webhooks.porta';
import type { AssinadorWebhookPorta } from '../../src/modulos/integracoes/aplicacao/portas/assinador-webhook.porta';
import type { CarteiraIntegracoesPorta } from '../../src/modulos/integracoes/aplicacao/portas/carteira-integracoes.porta';
import type { ChaveApiRepositorio } from '../../src/modulos/integracoes/aplicacao/portas/chave-api.repositorio';
import type {
  ClienteHttpWebhookPorta,
  EnvioWebhook,
} from '../../src/modulos/integracoes/aplicacao/portas/cliente-http-webhook.porta';
import type { ContadorFalhasAutenticacaoPorta } from '../../src/modulos/integracoes/aplicacao/portas/contador-falhas-autenticacao.porta';
import type {
  EntregaWebhookRepositorio,
  FiltroEntregas,
  PaginaEntregas,
} from '../../src/modulos/integracoes/aplicacao/portas/entrega-webhook.repositorio';
import type {
  AvisoWebhookDesativado,
  NotificadorIntegracoesPorta,
} from '../../src/modulos/integracoes/aplicacao/portas/notificador-integracoes.porta';
import type { PedidosIntegracoesPorta } from '../../src/modulos/integracoes/aplicacao/portas/pedidos-integracoes.porta';
import type { SegredosIntegracoesPorta } from '../../src/modulos/integracoes/aplicacao/portas/segredos-integracoes.porta';
import type { UsuariosIntegracoesPorta } from '../../src/modulos/integracoes/aplicacao/portas/usuarios-integracoes.porta';
import type { ValidadorDestinoPorta } from '../../src/modulos/integracoes/aplicacao/portas/validador-destino.porta';
import type { WebhookSaidaRepositorio } from '../../src/modulos/integracoes/aplicacao/portas/webhook-saida.repositorio';
import { ChaveApi } from '../../src/modulos/integracoes/dominio/chave-api.entidade';
import type { PedidoEventoWebhook } from '../../src/modulos/integracoes/dominio/corpo-evento-webhook';
import {
  EntregaWebhook,
  type ResultadoEnvioWebhook,
  type TentativaEntregaWebhook,
} from '../../src/modulos/integracoes/dominio/entrega-webhook.entidade';
import type { TipoEventoWebhook } from '../../src/modulos/integracoes/dominio/tipo-evento-webhook';
import { WebhookSaida } from '../../src/modulos/integracoes/dominio/webhook-saida.entidade';

export const OPCOES_INTEGRACOES_TESTE: OpcoesIntegracoes = {
  chavesMaximoPorOrganizacao: 3,
  falhasAutenticacaoPorMinuto: 30,
  webhooksMaximoPorOrganizacao: 2,
  webhooksTempoLimiteMs: 10_000,
  webhooksTentativas: 8,
  webhooksAtrasoInicialMs: 30_000,
  webhooksFalhasParaDesativar: 3,
  webhooksRetencaoDias: 30,
  webhooksConcorrencia: 10,
  exigirHttps: true,
  redePrivadaPermitida: false,
};

const linhasCapturadas: string[] = [];
let loggerUnico: PinoLogger | undefined;

/**
 * Logger real do Pino gravando numa memória (para conferir que nada sensível vai ao log). O
 * Pino guarda um logger raiz por processo de teste: todos os kits do arquivo dividem o mesmo
 * destino, e cada kit novo limpa as linhas.
 */
export function loggerCapturado(): { logger: PinoLogger; linhas: string[] } {
  linhasCapturadas.length = 0;
  loggerUnico ??= new PinoLogger({
    pinoHttp: [
      { level: 'debug' },
      new Writable({
        write(pedaco: Buffer | string, _codificacao, terminar) {
          linhasCapturadas.push(String(pedaco));
          terminar();
        },
      }),
    ],
  });
  return { logger: loggerUnico, linhas: linhasCapturadas };
}

export class ChavesApiMemoria implements ChaveApiRepositorio {
  readonly porId = new Map<string, ChaveApi>();
  readonly usos: { chaveId: string; agora: Date; ip: string }[] = [];

  inserir(chave: ChaveApi): Promise<void> {
    this.porId.set(chave.id, ChaveApi.restaurar(chave.paraProps()));
    return Promise.resolve();
  }
  salvar(chave: ChaveApi): Promise<void> {
    return this.inserir(chave);
  }
  private copia(chave: ChaveApi | undefined): ChaveApi | null {
    return chave === undefined ? null : ChaveApi.restaurar(chave.paraProps());
  }
  buscarPorPrefixo(prefixo: string): Promise<ChaveApi | null> {
    return Promise.resolve(
      this.copia([...this.porId.values()].find((chave) => chave.prefixo === prefixo)),
    );
  }
  bloquearPorId(id: string): Promise<ChaveApi | null> {
    return Promise.resolve(this.copia(this.porId.get(id)));
  }
  contarAtivasComBloqueio(organizacaoId: string): Promise<number> {
    return Promise.resolve(
      [...this.porId.values()].filter(
        (chave) => chave.organizacaoId === organizacaoId && chave.estaAtiva(),
      ).length,
    );
  }
  listar(organizacaoId: string): Promise<ChaveApi[]> {
    return Promise.resolve(
      [...this.porId.values()]
        .filter((chave) => chave.organizacaoId === organizacaoId)
        .reverse()
        .map((chave) => ChaveApi.restaurar(chave.paraProps())),
    );
  }
  registrarUso(chaveId: string, agora: Date, ip: string, usadoAntesDe: Date): Promise<void> {
    const chave = this.porId.get(chaveId);
    const ultimo = chave?.paraProps().ultimoUsoEm ?? null;
    if (chave !== undefined && (ultimo === null || ultimo < usadoAntesDe)) {
      chave.registrarUso(agora, ip);
      this.usos.push({ chaveId, agora, ip });
    }
    return Promise.resolve();
  }
}

export class WebhooksMemoria implements WebhookSaidaRepositorio {
  readonly porId = new Map<string, WebhookSaida>();

  inserir(webhook: WebhookSaida): Promise<void> {
    this.porId.set(webhook.id, WebhookSaida.restaurar(webhook.paraProps()));
    return Promise.resolve();
  }
  salvar(webhook: WebhookSaida): Promise<void> {
    return this.inserir(webhook);
  }
  buscarPorId(id: string): Promise<WebhookSaida | null> {
    const webhook = this.porId.get(id);
    return Promise.resolve(
      webhook === undefined ? null : WebhookSaida.restaurar(webhook.paraProps()),
    );
  }
  bloquearPorId(id: string): Promise<WebhookSaida | null> {
    return this.buscarPorId(id);
  }
  contarComBloqueio(organizacaoId: string): Promise<number> {
    return Promise.resolve(
      [...this.porId.values()].filter((webhook) => webhook.organizacaoId === organizacaoId).length,
    );
  }
  listar(organizacaoId: string): Promise<WebhookSaida[]> {
    return Promise.resolve(
      [...this.porId.values()]
        .filter((webhook) => webhook.organizacaoId === organizacaoId)
        .map((webhook) => WebhookSaida.restaurar(webhook.paraProps())),
    );
  }
  inscritosAtivos(organizacaoId: string, tipo: TipoEventoWebhook): Promise<WebhookSaida[]> {
    return Promise.resolve(
      [...this.porId.values()]
        .filter((webhook) => webhook.organizacaoId === organizacaoId && webhook.inscritoEm(tipo))
        .map((webhook) => WebhookSaida.restaurar(webhook.paraProps())),
    );
  }
  remover(id: string): Promise<void> {
    this.porId.delete(id);
    return Promise.resolve();
  }
}

export class EntregasMemoria implements EntregaWebhookRepositorio {
  readonly porId = new Map<string, EntregaWebhook>();
  readonly tentativasGravadas: TentativaEntregaWebhook[] = [];

  inserirSeNova(entrega: EntregaWebhook): Promise<boolean> {
    const repetida = [...this.porId.values()].some(
      (outra) =>
        outra.webhookId === entrega.webhookId && outra.eventoOrigem === entrega.eventoOrigem,
    );
    if (repetida) return Promise.resolve(false);
    this.porId.set(entrega.id, EntregaWebhook.restaurar(entrega.paraProps()));
    return Promise.resolve(true);
  }
  salvar(entrega: EntregaWebhook): Promise<void> {
    this.porId.set(entrega.id, EntregaWebhook.restaurar(entrega.paraProps()));
    return Promise.resolve();
  }
  buscarPorId(id: string): Promise<EntregaWebhook | null> {
    const entrega = this.porId.get(id);
    return Promise.resolve(
      entrega === undefined ? null : EntregaWebhook.restaurar(entrega.paraProps()),
    );
  }
  bloquearPorId(id: string): Promise<EntregaWebhook | null> {
    return this.buscarPorId(id);
  }
  registrarTentativa(tentativa: TentativaEntregaWebhook): Promise<void> {
    this.tentativasGravadas.push(tentativa);
    return Promise.resolve();
  }
  listar(filtro: FiltroEntregas): Promise<PaginaEntregas> {
    const todas = [...this.porId.values()]
      .filter(
        (entrega) =>
          entrega.webhookId === filtro.webhookId &&
          (filtro.status === undefined || entrega.status === filtro.status) &&
          (filtro.tipoEvento === undefined || entrega.tipoEvento === filtro.tipoEvento),
      )
      .reverse();
    const inicio = (filtro.pagina - 1) * filtro.tamanho;
    return Promise.resolve({
      itens: todas.slice(inicio, inicio + filtro.tamanho),
      total: todas.length,
    });
  }
  tentativas(entregaId: string): Promise<TentativaEntregaWebhook[]> {
    return Promise.resolve(
      this.tentativasGravadas.filter((tentativa) => tentativa.entregaId === entregaId),
    );
  }
  apagarCriadasAntes(limite: Date): Promise<number> {
    let apagadas = 0;
    for (const [id, entrega] of this.porId) {
      if (entrega.paraProps().criadoEm < limite) {
        this.porId.delete(id);
        apagadas += 1;
      }
    }
    return Promise.resolve(apagadas);
  }
}

/** Segredos previsíveis; o hash é o SHA-256 real para casar com o formato do domínio. */
export class SegredosFalsos implements SegredosIntegracoesPorta {
  private prefixos = 0;
  private segredos = 0;
  /** Prefixos a devolver antes da sequência (para simular colisão). */
  readonly prefixosForcados: string[] = [];

  gerarPrefixoChave(): string {
    const forcado = this.prefixosForcados.shift();
    if (forcado !== undefined) return forcado;
    this.prefixos += 1;
    return this.prefixos.toString(16).padStart(12, '0');
  }
  gerarSegredoChave(): string {
    this.segredos += 1;
    return `segredo${String(this.segredos)}`.padEnd(43, 'x');
  }
  hashSegredoChave(segredo: string): string {
    return createHash('sha256').update(segredo).digest('hex');
  }
  segredoConfere(segredo: string, hashGuardado: string): boolean {
    const calculado = Buffer.from(this.hashSegredoChave(segredo));
    const guardado = Buffer.from(hashGuardado);
    return calculado.length === guardado.length && timingSafeEqual(calculado, guardado);
  }
  gerarSegredoWebhook(): string {
    this.segredos += 1;
    return `whsec_${`segredo${String(this.segredos)}`.padEnd(43, 'y')}`;
  }
}

export class AssinadorFalso implements AssinadorWebhookPorta {
  assinar(segredo: string, timestampSegundos: number, corpo: string): string {
    return `v1=${segredo}|${String(timestampSegundos)}|${String(corpo.length)}`;
  }
}

export class ValidadorDestinoFalso implements ValidadorDestinoPorta {
  readonly proibidos = new Set(['127.0.0.1', '::1', '10.0.0.1']);
  enderecoProibido(ip: string): boolean {
    return this.proibidos.has(ip);
  }
}

export class ClienteHttpFalso implements ClienteHttpWebhookPorta {
  readonly envios: EnvioWebhook[] = [];
  /** Respostas em ordem; sem resposta na fila, 200. */
  readonly respostas: ResultadoEnvioWebhook[] = [];
  enviar(envio: EnvioWebhook): Promise<ResultadoEnvioWebhook> {
    this.envios.push(envio);
    return Promise.resolve(this.respostas.shift() ?? { statusHttp: 200, duracaoMs: 5, erro: null });
  }
}

export class AgendadorWebhooksFalso implements AgendadorWebhooksPorta {
  readonly entregas: string[] = [];
  readonly reenvios: { entregaId: string; reenvio: number }[] = [];
  entregar(entregaId: string): Promise<void> {
    this.entregas.push(entregaId);
    return Promise.resolve();
  }
  reenviar(entregaId: string, reenvio: number): Promise<void> {
    this.reenvios.push({ entregaId, reenvio });
    return Promise.resolve();
  }
}

export class ContadorFalhasFalso implements ContadorFalhasAutenticacaoPorta {
  readonly falhas = new Map<string, number>();
  constructor(private readonly limite = 30) {}
  bloqueado(ip: string): Promise<number | null> {
    return Promise.resolve((this.falhas.get(ip) ?? 0) >= this.limite ? 42 : null);
  }
  registrarFalha(ip: string): Promise<void> {
    this.falhas.set(ip, (this.falhas.get(ip) ?? 0) + 1);
    return Promise.resolve();
  }
}

export class AcessoOrganizacaoFalso implements AcessoOrganizacaoPorta {
  readonly bloqueadas = new Set<string>();
  /** `<organizacaoId>:<usuarioId>` de quem é Admin ativo. */
  readonly admins = new Set<string>();
  organizacaoBloqueada(organizacaoId: string): Promise<boolean> {
    return Promise.resolve(this.bloqueadas.has(organizacaoId));
  }
  ehAdminAtivo(organizacaoId: string, usuarioId: string): Promise<boolean> {
    return Promise.resolve(this.admins.has(`${organizacaoId}:${usuarioId}`));
  }
}

export class UsuariosIntegracoesFalsos implements UsuariosIntegracoesPorta {
  readonly nomesPorId = new Map<string, string>([['u1', 'Ana Admin']]);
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

export class NotificadorIntegracoesFalso implements NotificadorIntegracoesPorta {
  readonly avisos: AvisoWebhookDesativado[] = [];
  webhookDesativado(aviso: AvisoWebhookDesativado): Promise<void> {
    this.avisos.push(aviso);
    return Promise.resolve();
  }
}

export const PEDIDO_EVENTO_TESTE: PedidoEventoWebhook = {
  id: 'p1',
  nivel: 'SILVER',
  status: 'CODIGO_RECEBIDO',
  numeroTelefone: '+5511988427310',
  codigoRecebido: '482915',
  precoCentavos: 1300,
  criadoEm: new Date('2026-12-03T12:00:00.000Z'),
  atualizadoEm: new Date('2026-12-03T12:01:00.000Z'),
};

/** Registra as chamadas; devolve um pedido mínimo com o id pedido. */
export class PedidosIntegracoesFalsos implements PedidosIntegracoesPorta {
  readonly chamadas: { operacao: string; argumentos: unknown[] }[] = [];
  readonly pedidosEvento = new Map<string, PedidoEventoWebhook>([['p1', PEDIDO_EVENTO_TESTE]]);

  private registrar(operacao: string, ...argumentos: unknown[]): void {
    this.chamadas.push({ operacao, argumentos });
  }
  paraEvento(pedidoId: string): Promise<PedidoEventoWebhook | null> {
    return Promise.resolve(this.pedidosEvento.get(pedidoId) ?? null);
  }
  criar(autor: AutorChaveApi, nivel: NivelPedidoPublico): Promise<PedidoPublico> {
    this.registrar('criar', autor, nivel);
    return Promise.resolve(pedidoPublicoTeste('p-novo'));
  }
  obter(organizacaoId: string, pedidoId: string): Promise<PedidoPublico> {
    this.registrar('obter', organizacaoId, pedidoId);
    return Promise.resolve(pedidoPublicoTeste(pedidoId));
  }
  listar(organizacaoId: string, filtro: FiltroPedidosPublicos): Promise<PaginaPedidosPublicos> {
    this.registrar('listar', organizacaoId, filtro);
    return Promise.resolve({ itens: [], total: 0, pagina: filtro.pagina, tamanho: filtro.tamanho });
  }
  solicitarNovoSms(organizacaoId: string, pedidoId: string): Promise<PedidoPublico> {
    this.registrar('solicitarNovoSms', organizacaoId, pedidoId);
    return Promise.resolve(pedidoPublicoTeste(pedidoId));
  }
  cancelar(autor: AutorChaveApi, pedidoId: string): Promise<PedidoPublico> {
    this.registrar('cancelar', autor, pedidoId);
    return Promise.resolve(pedidoPublicoTeste(pedidoId));
  }
  precos(): Promise<PrecoPublico[]> {
    return Promise.resolve([{ nivel: 'BRONZE', precoCentavos: 900, disponivel: true }]);
  }
}

export class CarteiraIntegracoesFalsa implements CarteiraIntegracoesPorta {
  saldo(): Promise<SaldoPublico> {
    return Promise.resolve({ saldoDisponivelCentavos: 5000, saldoReservadoCentavos: 1300 });
  }
}

export function pedidoPublicoTeste(id: string): PedidoPublico {
  return {
    id,
    nivel: 'SILVER',
    status: 'AGUARDANDO_CODIGO',
    motivoCancelamento: null,
    precoCentavos: 1300,
    numeroTelefone: '+5511988427310',
    codigoRecebido: null,
    codigoRecebidoEm: null,
    codigoApagado: false,
    janelaExpiraEm: '2026-12-03T12:20:00.000Z',
    tentativaPrazoEm: null,
    cancelavelApos: null,
    podeCancelar: true,
    podeSolicitarNovoSms: false,
    tentativaAtual: 1,
    tentativasMaximas: 3,
    criadoPor: { usuarioId: 'u1', nome: 'Ana Admin' },
    origem: 'API',
    ativacaoWaba: null,
    estorno: null,
    linhaDoTempo: [],
    criadoEm: '2026-12-03T12:00:00.000Z',
    atualizadoEm: '2026-12-03T12:00:00.000Z',
    finalizadoEm: null,
  };
}

/** Todos os casos de uso do módulo montados sobre os falsos, prontos para inspeção. */
export function kitIntegracoes(opcoes: Partial<OpcoesIntegracoes> = {}) {
  const { logger, linhas } = loggerCapturado();
  const falsos = {
    chaves: new ChavesApiMemoria(),
    webhooks: new WebhooksMemoria(),
    entregas: new EntregasMemoria(),
    segredos: new SegredosFalsos(),
    assinador: new AssinadorFalso(),
    validador: new ValidadorDestinoFalso(),
    cliente: new ClienteHttpFalso(),
    agendador: new AgendadorWebhooksFalso(),
    contador: new ContadorFalhasFalso(),
    acesso: new AcessoOrganizacaoFalso(),
    usuarios: new UsuariosIntegracoesFalsos(),
    notificador: new NotificadorIntegracoesFalso(),
    pedidos: new PedidosIntegracoesFalsos(),
    carteira: new CarteiraIntegracoesFalsa(),
    auditoria: new AuditoriaFalsa(),
    transacao: new TransacaoFalsa(),
    relogio: new RelogioFalso(),
    ids: new GeradorIdSequencial(),
    cifrador: new CifradorFalso(),
    opcoes: { ...OPCOES_INTEGRACOES_TESTE, ...opcoes },
    logger,
    linhas,
  };
  const f = falsos;
  const casos = {
    criarChave: new CriarChaveApiCasoDeUso(
      f.chaves,
      f.segredos,
      f.usuarios,
      f.auditoria,
      f.transacao,
      f.ids,
      f.relogio,
      f.opcoes,
    ),
    listarChaves: new ListarChavesApiCasoDeUso(f.chaves, f.usuarios),
    revogarChave: new RevogarChaveApiCasoDeUso(
      f.chaves,
      f.usuarios,
      f.auditoria,
      f.transacao,
      f.relogio,
    ),
    autenticar: new AutenticarChaveApiCasoDeUso(
      f.chaves,
      f.segredos,
      f.acesso,
      f.contador,
      f.relogio,
      f.logger,
    ),
    criarWebhook: new CriarWebhookCasoDeUso(
      f.webhooks,
      f.segredos,
      f.validador,
      f.cifrador,
      f.auditoria,
      f.transacao,
      f.ids,
      f.relogio,
      f.opcoes,
    ),
    listarWebhooks: new ListarWebhooksCasoDeUso(f.webhooks),
    obterWebhook: new ObterWebhookCasoDeUso(f.webhooks),
    atualizarWebhook: new AtualizarWebhookCasoDeUso(
      f.webhooks,
      f.validador,
      f.auditoria,
      f.transacao,
      f.relogio,
      f.opcoes,
    ),
    rotacionarSegredo: new RotacionarSegredoWebhookCasoDeUso(
      f.webhooks,
      f.segredos,
      f.cifrador,
      f.auditoria,
      f.transacao,
      f.relogio,
    ),
    removerWebhook: new RemoverWebhookCasoDeUso(f.webhooks, f.auditoria, f.transacao),
    testarWebhook: new TestarWebhookCasoDeUso(
      f.webhooks,
      f.entregas,
      f.agendador,
      f.transacao,
      f.ids,
      f.relogio,
    ),
    registrarEvento: new RegistrarEventoParaWebhooksCasoDeUso(
      f.webhooks,
      f.entregas,
      f.pedidos,
      f.agendador,
      f.transacao,
      f.ids,
      f.relogio,
      f.logger,
    ),
    entregar: new EntregarWebhookCasoDeUso(
      f.entregas,
      f.webhooks,
      f.cliente,
      f.assinador,
      f.notificador,
      f.cifrador,
      f.auditoria,
      f.transacao,
      f.ids,
      f.relogio,
      f.opcoes,
      f.logger,
    ),
    listarEntregas: new ListarEntregasWebhookCasoDeUso(f.webhooks, f.entregas),
    obterEntrega: new ObterEntregaWebhookCasoDeUso(f.webhooks, f.entregas),
    reenviarEntrega: new ReenviarEntregaWebhookCasoDeUso(
      f.webhooks,
      f.entregas,
      f.agendador,
      f.transacao,
      f.relogio,
    ),
    limparEntregas: new LimparEntregasAntigasCasoDeUso(f.entregas, f.relogio, f.opcoes),
    criarPedido: new CriarPedidoPublicoCasoDeUso(f.pedidos),
    obterPedido: new ObterPedidoPublicoCasoDeUso(f.pedidos),
    listarPedidos: new ListarPedidosPublicosCasoDeUso(f.pedidos),
    novoSms: new SolicitarNovoSmsPublicoCasoDeUso(f.pedidos),
    cancelarPedido: new CancelarPedidoPublicoCasoDeUso(f.pedidos),
    saldo: new ConsultarSaldoPublicoCasoDeUso(f.carteira),
    precos: new ConsultarPrecosPublicosCasoDeUso(f.pedidos),
  };
  return { ...falsos, casos };
}
