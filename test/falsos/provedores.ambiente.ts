import { AtivarProvedorCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/ativar-provedor.caso-de-uso';
import { AtualizarOfertasCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/atualizar-ofertas.caso-de-uso';
import { AtualizarSaldosCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/atualizar-saldos.caso-de-uso';
import { CancelarTentativaCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/cancelar-tentativa.caso-de-uso';
import { ConcluirTentativaCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/concluir-tentativa.caso-de-uso';
import { ConfigurarProvedorCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/configurar-provedor.caso-de-uso';
import { ConsultarCotacaoVigenteCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/consultar-cotacao-vigente.caso-de-uso';
import { ConsultarCustosPorPedidosCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/consultar-custos-por-pedidos.caso-de-uso';
import { ConsultarDisponibilidadeNiveisCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/consultar-disponibilidade-niveis.caso-de-uso';
import { ConsultarEstadoTentativaCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/consultar-estado-tentativa.caso-de-uso';
import { ConsultarTentativaCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/consultar-tentativa.caso-de-uso';
import { DefinirPrioridadeProvedorCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/definir-prioridade-provedor.caso-de-uso';
import { DesativarProvedorCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/desativar-provedor.caso-de-uso';
import { EncerrarTentativaPeloProvedorCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/encerrar-tentativa-pelo-provedor.caso-de-uso';
import { GerarTokenWebhookOnlineSimCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/gerar-token-webhook-onlinesim.caso-de-uso';
import { LimparCodigosAntigosCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/limpar-codigos-antigos.caso-de-uso';
import { ResumirProvedoresPeriodoCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/resumir-provedores-periodo.caso-de-uso';
import { ResumirTentativasPorPedidosCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/resumir-tentativas-por-pedidos.caso-de-uso';
import { SolicitarAtualizacaoSaldoCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/solicitar-atualizacao-saldo.caso-de-uso';
import { ListarProvedoresCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/listar-provedores.caso-de-uso';
import { ListarTentativasDoPedidoCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/listar-tentativas-do-pedido.caso-de-uso';
import { ListarTentativasCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/listar-tentativas.caso-de-uso';
import { PedirNovoSmsCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/pedir-novo-sms.caso-de-uso';
import { ReceberWebhookChipSmsCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/receber-webhook-chipsms.caso-de-uso';
import { ReceberWebhookOnlineSimCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/receber-webhook-onlinesim.caso-de-uso';
import { RegistrarCodigoCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/registrar-codigo.caso-de-uso';
import { RegistrarCotacaoDolarCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/registrar-cotacao-dolar.caso-de-uso';
import { RegistrarFalhaProvedorCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/registrar-falha-provedor.caso-de-uso';
import { RegistrarSucessoProvedorCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/registrar-sucesso-provedor.caso-de-uso';
import { SolicitarNumeroCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/solicitar-numero.caso-de-uso';
import { VarrerTentativasCasoDeUso } from '../../src/modulos/provedores/aplicacao/casos-de-uso/varrer-tentativas.caso-de-uso';
import type { AssinaturaWebhookPorta } from '../../src/modulos/provedores/aplicacao/portas/assinatura-webhook.porta';
import type { OpcoesProvedores } from '../../src/modulos/provedores/aplicacao/portas/opcoes-provedores';
import type { TokenWebhookPorta } from '../../src/modulos/provedores/aplicacao/portas/token-webhook.porta';
import { LeitorCandidatos } from '../../src/modulos/provedores/aplicacao/roteamento/leitor-candidatos';
import {
  AgendadorMemoria,
  AgendadorSaldoMemoria,
  AuditoriaMemoria,
  CacheOfertasMemoria,
  CifradorFalso,
  CotacaoRepositorioMemoria,
  DeduplicadorMemoria,
  GeradorIdSequencial,
  LimitadorFalso,
  NotificadorMemoria,
  opcoesProvedores,
  ProvedorRepositorioMemoria,
  PublicadorMemoria,
  RegistroFalso,
  RelogioFalso,
  TentativaRepositorioMemoria,
  TransacaoFalsa,
  ValidadorFalso,
} from './provedores.falsos';

/** Assinatura falsa: confere quando a assinatura é `ok:<segredo>`. */
export class AssinaturaFalsa implements AssinaturaWebhookPorta {
  confere(dados: { assinatura: string; segredo: string }): boolean {
    return dados.assinatura === `ok:${dados.segredo}`;
  }
}

/** Token falso: hash = `hash:<token>`. */
export class TokenFalso implements TokenWebhookPorta {
  gerar(): { token: string; hash: string } {
    return { token: 'tok', hash: 'hash:tok' };
  }

  confere(token: string, hash: string): boolean {
    return hash === `hash:${token}`;
  }
}

/**
 * Todas as dependências falsas e os casos de uso do módulo provedores ligados a elas. As opções
 * são um objeto compartilhado: mudar `ambiente.opcoes` vale para todos os casos de uso.
 */
export class AmbienteProvedores {
  readonly relogio = new RelogioFalso();
  readonly geradorId = new GeradorIdSequencial();
  readonly transacao = new TransacaoFalsa();
  readonly auditoria = new AuditoriaMemoria();
  readonly publicador = new PublicadorMemoria();
  readonly notificador = new NotificadorMemoria();
  readonly cifrador = new CifradorFalso();
  readonly limitador = new LimitadorFalso();
  readonly provedores = new ProvedorRepositorioMemoria();
  readonly tentativas = new TentativaRepositorioMemoria();
  readonly cotacoes = new CotacaoRepositorioMemoria();
  readonly cache = new CacheOfertasMemoria();
  readonly agendador = new AgendadorMemoria();
  readonly agendadorSaldo = new AgendadorSaldoMemoria();
  readonly deduplicador = new DeduplicadorMemoria();
  readonly registro = new RegistroFalso();
  readonly validador = new ValidadorFalso();
  readonly opcoes = opcoesProvedores();
  readonly assinatura = new AssinaturaFalsa();
  readonly token = new TokenFalso();
  readonly registrarFalha = new RegistrarFalhaProvedorCasoDeUso(
    this.provedores,
    this.relogio,
    this.transacao,
    this.auditoria,
    this.notificador,
    this.opcoes,
  );
  readonly registrarSucesso = new RegistrarSucessoProvedorCasoDeUso(
    this.provedores,
    this.relogio,
    this.transacao,
  );
  readonly registrarCodigo = new RegistrarCodigoCasoDeUso(
    this.tentativas,
    this.relogio,
    this.transacao,
    this.publicador,
  );
  readonly encerrar = new EncerrarTentativaPeloProvedorCasoDeUso(
    this.tentativas,
    this.relogio,
    this.transacao,
    this.publicador,
  );
  readonly leitor = new LeitorCandidatos(
    this.provedores,
    this.tentativas,
    this.cache,
    this.registro,
    this.relogio,
    this.opcoes,
  );
  readonly cotacaoVigente = new ConsultarCotacaoVigenteCasoDeUso(
    this.cotacoes,
    this.relogio,
    this.opcoes,
  );
  readonly solicitar = new SolicitarNumeroCasoDeUso(
    this.leitor,
    this.registrarFalha,
    this.registrarSucesso,
    this.tentativas,
    this.registro,
    this.agendador,
    this.geradorId,
    this.relogio,
    this.transacao,
  );
  readonly disponibilidade = new ConsultarDisponibilidadeNiveisCasoDeUso(this.leitor);
  readonly consultarEstado = new ConsultarEstadoTentativaCasoDeUso(
    this.registrarCodigo,
    this.encerrar,
    this.registrarFalha,
    this.registrarSucesso,
    this.tentativas,
    this.provedores,
    this.registro,
    this.agendador,
    this.limitador,
    this.relogio,
  );
  readonly cancelar = new CancelarTentativaCasoDeUso(
    this.registrarCodigo,
    this.registrarFalha,
    this.tentativas,
    this.provedores,
    this.registro,
    this.agendador,
    this.relogio,
    this.transacao,
    this.opcoes,
  );
  readonly concluir = new ConcluirTentativaCasoDeUso(
    this.tentativas,
    this.provedores,
    this.registro,
    this.agendador,
    this.relogio,
    this.transacao,
    this.opcoes,
  );
  readonly novoSms = new PedirNovoSmsCasoDeUso(
    this.registrarFalha,
    this.tentativas,
    this.provedores,
    this.registro,
    this.agendador,
    this.relogio,
    this.transacao,
  );
  readonly consultarTentativa = new ConsultarTentativaCasoDeUso(
    this.tentativas,
    this.provedores,
    this.registro,
  );
  readonly listarDoPedido = new ListarTentativasDoPedidoCasoDeUso(
    this.tentativas,
    this.provedores,
    this.registro,
  );
  readonly custos = new ConsultarCustosPorPedidosCasoDeUso(this.tentativas);
  readonly solicitarSaldo = new SolicitarAtualizacaoSaldoCasoDeUso(
    this.provedores,
    this.agendadorSaldo,
    this.relogio,
  );
  readonly resumirProvedores = new ResumirProvedoresPeriodoCasoDeUso(
    this.provedores,
    this.tentativas,
  );
  readonly resumirPorPedidos = new ResumirTentativasPorPedidosCasoDeUso(
    this.provedores,
    this.tentativas,
  );
  readonly listarTentativas = new ListarTentativasCasoDeUso(this.tentativas);
  readonly listarProvedores = new ListarProvedoresCasoDeUso(
    this.provedores,
    this.tentativas,
    this.cache,
    this.registro,
    this.validador,
    this.relogio,
    this.opcoes,
  );
  readonly atualizarOfertas = new AtualizarOfertasCasoDeUso(
    this.cotacaoVigente,
    this.registrarFalha,
    this.registrarSucesso,
    this.provedores,
    this.tentativas,
    this.cache,
    this.registro,
    this.relogio,
    this.opcoes,
  );
  readonly atualizarSaldos = new AtualizarSaldosCasoDeUso(
    this.cotacaoVigente,
    this.registrarFalha,
    this.provedores,
    this.registro,
    this.notificador,
    this.relogio,
    this.transacao,
    this.opcoes,
  );
  readonly varrer = new VarrerTentativasCasoDeUso(
    this.encerrar,
    this.tentativas,
    this.agendador,
    this.relogio,
    this.transacao,
  );
  readonly limpar = new LimparCodigosAntigosCasoDeUso(this.tentativas, this.relogio, this.opcoes);
  readonly webhookChipSms = new ReceberWebhookChipSmsCasoDeUso(
    this.provedores,
    this.tentativas,
    this.agendador,
    this.deduplicador,
    this.assinatura,
    this.cifrador,
    this.relogio,
    this.opcoes,
  );
  readonly webhookOnlineSim = new ReceberWebhookOnlineSimCasoDeUso(
    this.provedores,
    this.tentativas,
    this.agendador,
    this.token,
    this.relogio,
  );
  readonly ativar = new AtivarProvedorCasoDeUso(
    this.provedores,
    this.validador,
    this.geradorId,
    this.relogio,
    this.transacao,
    this.auditoria,
    this.opcoes,
  );
  readonly desativar = new DesativarProvedorCasoDeUso(
    this.provedores,
    this.validador,
    this.geradorId,
    this.relogio,
    this.transacao,
    this.auditoria,
  );
  readonly configurar = new ConfigurarProvedorCasoDeUso(
    this.provedores,
    this.validador,
    this.cifrador,
    this.geradorId,
    this.relogio,
    this.transacao,
    this.auditoria,
  );
  readonly prioridade = new DefinirPrioridadeProvedorCasoDeUso(
    this.provedores,
    this.validador,
    this.geradorId,
    this.relogio,
    this.transacao,
    this.auditoria,
  );
  readonly gerarToken = new GerarTokenWebhookOnlineSimCasoDeUso(
    this.provedores,
    this.validador,
    this.geradorId,
    this.relogio,
    this.transacao,
    this.auditoria,
    this.token,
    this.opcoes,
  );
  readonly registrarCotacao = new RegistrarCotacaoDolarCasoDeUso(
    this.cotacoes,
    this.geradorId,
    this.relogio,
    this.transacao,
    this.auditoria,
  );

  constructor(mudancasOpcoes: Partial<OpcoesProvedores> = {}) {
    Object.assign(this.opcoes, mudancasOpcoes);
  }
}
