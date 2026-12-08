import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { AtivarProvedorCasoDeUso } from './aplicacao/casos-de-uso/ativar-provedor.caso-de-uso';
import { AtualizarOfertasCasoDeUso } from './aplicacao/casos-de-uso/atualizar-ofertas.caso-de-uso';
import { AtualizarSaldosCasoDeUso } from './aplicacao/casos-de-uso/atualizar-saldos.caso-de-uso';
import { CancelarTentativaCasoDeUso } from './aplicacao/casos-de-uso/cancelar-tentativa.caso-de-uso';
import { ConcluirTentativaCasoDeUso } from './aplicacao/casos-de-uso/concluir-tentativa.caso-de-uso';
import { ConfigurarProvedorCasoDeUso } from './aplicacao/casos-de-uso/configurar-provedor.caso-de-uso';
import { ConsultarCotacaoVigenteCasoDeUso } from './aplicacao/casos-de-uso/consultar-cotacao-vigente.caso-de-uso';
import { ConsultarCustosPorPedidosCasoDeUso } from './aplicacao/casos-de-uso/consultar-custos-por-pedidos.caso-de-uso';
import { ConsultarDisponibilidadeNiveisCasoDeUso } from './aplicacao/casos-de-uso/consultar-disponibilidade-niveis.caso-de-uso';
import { ConsultarEstadoTentativaCasoDeUso } from './aplicacao/casos-de-uso/consultar-estado-tentativa.caso-de-uso';
import { ConsultarTentativaCasoDeUso } from './aplicacao/casos-de-uso/consultar-tentativa.caso-de-uso';
import { DefinirPrioridadeProvedorCasoDeUso } from './aplicacao/casos-de-uso/definir-prioridade-provedor.caso-de-uso';
import { DesativarProvedorCasoDeUso } from './aplicacao/casos-de-uso/desativar-provedor.caso-de-uso';
import { EncerrarTentativaPeloProvedorCasoDeUso } from './aplicacao/casos-de-uso/encerrar-tentativa-pelo-provedor.caso-de-uso';
import { GerarTokenWebhookOnlineSimCasoDeUso } from './aplicacao/casos-de-uso/gerar-token-webhook-onlinesim.caso-de-uso';
import { LimparCodigosAntigosCasoDeUso } from './aplicacao/casos-de-uso/limpar-codigos-antigos.caso-de-uso';
import { ListarProvedoresCasoDeUso } from './aplicacao/casos-de-uso/listar-provedores.caso-de-uso';
import { ResumirProvedoresPeriodoCasoDeUso } from './aplicacao/casos-de-uso/resumir-provedores-periodo.caso-de-uso';
import { ResumirTentativasPorPedidosCasoDeUso } from './aplicacao/casos-de-uso/resumir-tentativas-por-pedidos.caso-de-uso';
import { SolicitarAtualizacaoSaldoCasoDeUso } from './aplicacao/casos-de-uso/solicitar-atualizacao-saldo.caso-de-uso';
import { AGENDADOR_SALDO } from './aplicacao/portas/agendador-saldo.porta';
import { AgendadorSaldoBullmq } from './infraestrutura/filas/agendador-saldo.redis';
import { ListarTentativasDoPedidoCasoDeUso } from './aplicacao/casos-de-uso/listar-tentativas-do-pedido.caso-de-uso';
import { ListarTentativasCasoDeUso } from './aplicacao/casos-de-uso/listar-tentativas.caso-de-uso';
import { PedirNovoSmsCasoDeUso } from './aplicacao/casos-de-uso/pedir-novo-sms.caso-de-uso';
import { ReceberWebhookChipSmsCasoDeUso } from './aplicacao/casos-de-uso/receber-webhook-chipsms.caso-de-uso';
import { ReceberWebhookOnlineSimCasoDeUso } from './aplicacao/casos-de-uso/receber-webhook-onlinesim.caso-de-uso';
import { RegistrarCodigoCasoDeUso } from './aplicacao/casos-de-uso/registrar-codigo.caso-de-uso';
import { RegistrarCotacaoDolarCasoDeUso } from './aplicacao/casos-de-uso/registrar-cotacao-dolar.caso-de-uso';
import { RegistrarFalhaProvedorCasoDeUso } from './aplicacao/casos-de-uso/registrar-falha-provedor.caso-de-uso';
import { RegistrarSucessoProvedorCasoDeUso } from './aplicacao/casos-de-uso/registrar-sucesso-provedor.caso-de-uso';
import { SolicitarNumeroCasoDeUso } from './aplicacao/casos-de-uso/solicitar-numero.caso-de-uso';
import { VarrerTentativasCasoDeUso } from './aplicacao/casos-de-uso/varrer-tentativas.caso-de-uso';
import { AGENDADOR_TENTATIVAS } from './aplicacao/portas/agendador-tentativas.porta';
import { ASSINATURA_WEBHOOK_CHIPSMS } from './aplicacao/portas/assinatura-webhook.porta';
import { CACHE_OFERTAS } from './aplicacao/portas/cache-ofertas.porta';
import { COTACAO_REPOSITORIO } from './aplicacao/portas/cotacao.repositorio';
import { DEDUPLICADOR_WEBHOOK } from './aplicacao/portas/deduplicador-webhook.porta';
import { NOTIFICADOR_PLATAFORMA } from './aplicacao/portas/notificador-plataforma.porta';
import { OPCOES_PROVEDORES, type OpcoesProvedores } from './aplicacao/portas/opcoes-provedores';
import { PROVEDOR_REPOSITORIO } from './aplicacao/portas/provedor.repositorio';
import { REGISTRO_PROVEDORES } from './aplicacao/portas/registro-provedores.porta';
import { TENTATIVA_REPOSITORIO } from './aplicacao/portas/tentativa.repositorio';
import { TOKEN_WEBHOOK } from './aplicacao/portas/token-webhook.porta';
import { VALIDADOR_CONFIGURACAO } from './aplicacao/portas/validador-configuracao.porta';
import { LeitorCandidatos } from './aplicacao/roteamento/leitor-candidatos';
import { WebhooksProvedoresControlador } from './apresentacao/webhooks-provedores.controlador';
import { ARMAZENAMENTO_SIMULADO } from './infraestrutura/adaptadores/simulado.adaptador';
import {
  OPCOES_ADAPTADORES,
  type OpcoesAdaptadores,
  RegistroProvedores,
} from './infraestrutura/configuracao/registro-provedores';
import { ValidadorConfiguracaoZod } from './infraestrutura/configuracao/validador-configuracao.zod';
import { AgendadorTentativasBullmq } from './infraestrutura/filas/agendador-tentativas.redis';
import {
  FILA_PROVEDORES_CONSULTA,
  FILA_PROVEDORES_MANUTENCAO,
  FILA_PROVEDORES_OFERTAS,
  FILA_PROVEDORES_SALDO,
  OPCOES_FILAS_PROVEDORES,
  type OpcoesFilasProvedores,
} from './infraestrutura/filas/filas-provedores';
import {
  AgendadorRotinasProvedores,
  ConsultaProvedoresProcessador,
  ManutencaoProvedoresProcessador,
  OfertasProvedoresProcessador,
  SaldoProvedoresProcessador,
} from './infraestrutura/filas/provedores.processadores';
import { NotificadorNotificacoesAdaptador } from './infraestrutura/notificacao/notificador-notificacoes.adaptador';
import { CotacaoRepositorioPrisma } from './infraestrutura/persistencia/cotacao.repositorio.prisma';
import { ProvedorRepositorioPrisma } from './infraestrutura/persistencia/provedor.repositorio.prisma';
import { TentativaRepositorioPrisma } from './infraestrutura/persistencia/tentativa.repositorio.prisma';
import { ArmazenamentoSimuladoRedis } from './infraestrutura/redis/armazenamento-simulado.redis';
import { CacheOfertasRedis } from './infraestrutura/redis/cache-ofertas.redis';
import { DeduplicadorWebhookRedis } from './infraestrutura/redis/deduplicador-webhook.redis';
import { AssinaturaChipSmsCripto } from './infraestrutura/webhook/assinatura-chipsms.cripto';
import { TokenWebhookCripto } from './infraestrutura/webhook/token-webhook.cripto';
import { NotificacoesModulo } from '../notificacoes/notificacoes.modulo';

type Config = ConfigService<Ambiente, true>;

function opcoesProvedores(config: Config): OpcoesProvedores {
  return {
    producao: config.get('NODE_ENV', { infer: true }) === 'production',
    apiUrl: config.get('API_URL', { infer: true }),
    ofertasTtlSegundos: config.get('PROVEDORES_OFERTAS_TTL_SEGUNDOS', { infer: true }),
    saldoAlertaCentavos: config.get('PROVEDORES_SALDO_ALERTA_CENTAVOS', { infer: true }),
    falhasParaRetirada: config.get('PROVEDORES_FALHAS_PARA_RETIRADA', { infer: true }),
    retiradaSegundos: config.get('PROVEDORES_RETIRADA_SEGUNDOS', { infer: true }),
    webhookToleranciaSegundos: config.get('PROVEDORES_WEBHOOK_TOLERANCIA_SEGUNDOS', {
      infer: true,
    }),
    taxaEntregaDias: config.get('ROTEAMENTO_TAXA_ENTREGA_DIAS', { infer: true }),
    amostraMinima: config.get('ROTEAMENTO_AMOSTRA_MINIMA', { infer: true }),
    taxaPadraoPercentual: config.get('ROTEAMENTO_TAXA_PADRAO_PERCENTUAL', { infer: true }),
    cotacaoInicial: {
      valor: config.get('COTACAO_DOLAR_INICIAL', { infer: true }),
      data: config.get('COTACAO_DOLAR_INICIAL_DATA', { infer: true }),
    },
    cotacaoDiasAviso: config.get('COTACAO_DOLAR_DIAS_AVISO', { infer: true }),
    retencaoCodigoDias: config.get('PROVEDORES_RETENCAO_CODIGO_DIAS', { infer: true }),
    repeticaoSegundos: config.get('PROVEDORES_REPETICAO_SEGUNDOS', { infer: true }),
  };
}

function opcoesAdaptadores(config: Config): OpcoesAdaptadores {
  return {
    tempos: {
      timeoutMs: config.get('PROVEDORES_TIMEOUT_MS', { infer: true }),
      compraTimeoutMs: config.get('PROVEDORES_COMPRA_TIMEOUT_MS', { infer: true }),
    },
    simulado: {
      atrasoCodigoSegundos: config.get('PROVEDOR_SIMULADO_ATRASO_CODIGO_SEGUNDOS', { infer: true }),
      comportamento: config.get('PROVEDOR_SIMULADO_COMPORTAMENTO', { infer: true }),
      custoCentavos: config.get('PROVEDOR_SIMULADO_CUSTO_CENTAVOS', { infer: true }),
    },
  };
}

function opcoesFilas(config: Config): OpcoesFilasProvedores {
  return {
    ofertasIntervaloSegundos: config.get('PROVEDORES_OFERTAS_INTERVALO_SEGUNDOS', { infer: true }),
    saldoIntervaloSegundos: config.get('PROVEDORES_SALDO_INTERVALO_SEGUNDOS', { infer: true }),
  };
}

/**
 * Provedores de números e roteamento (spec 005). Exporta os casos de uso que a 006 (pedidos)
 * e a 010 (painel) chamam; adaptadores, filas e repositórios ficam internos.
 */
@Module({
  imports: [
    NotificacoesModulo,
    BullModule.registerQueue(
      { name: FILA_PROVEDORES_OFERTAS },
      { name: FILA_PROVEDORES_SALDO },
      { name: FILA_PROVEDORES_CONSULTA },
      { name: FILA_PROVEDORES_MANUTENCAO },
    ),
  ],
  controllers: [WebhooksProvedoresControlador],
  providers: [
    { provide: OPCOES_PROVEDORES, inject: [ConfigService], useFactory: opcoesProvedores },
    { provide: OPCOES_ADAPTADORES, inject: [ConfigService], useFactory: opcoesAdaptadores },
    { provide: OPCOES_FILAS_PROVEDORES, inject: [ConfigService], useFactory: opcoesFilas },
    { provide: PROVEDOR_REPOSITORIO, useClass: ProvedorRepositorioPrisma },
    { provide: TENTATIVA_REPOSITORIO, useClass: TentativaRepositorioPrisma },
    { provide: COTACAO_REPOSITORIO, useClass: CotacaoRepositorioPrisma },
    { provide: CACHE_OFERTAS, useClass: CacheOfertasRedis },
    { provide: DEDUPLICADOR_WEBHOOK, useClass: DeduplicadorWebhookRedis },
    { provide: ARMAZENAMENTO_SIMULADO, useClass: ArmazenamentoSimuladoRedis },
    { provide: AGENDADOR_TENTATIVAS, useClass: AgendadorTentativasBullmq },
    { provide: AGENDADOR_SALDO, useClass: AgendadorSaldoBullmq },
    { provide: VALIDADOR_CONFIGURACAO, useClass: ValidadorConfiguracaoZod },
    { provide: REGISTRO_PROVEDORES, useClass: RegistroProvedores },
    { provide: TOKEN_WEBHOOK, useClass: TokenWebhookCripto },
    { provide: ASSINATURA_WEBHOOK_CHIPSMS, useClass: AssinaturaChipSmsCripto },
    { provide: NOTIFICADOR_PLATAFORMA, useClass: NotificadorNotificacoesAdaptador },
    LeitorCandidatos,
    AtivarProvedorCasoDeUso,
    AtualizarOfertasCasoDeUso,
    AtualizarSaldosCasoDeUso,
    CancelarTentativaCasoDeUso,
    ConcluirTentativaCasoDeUso,
    ConfigurarProvedorCasoDeUso,
    ConsultarCotacaoVigenteCasoDeUso,
    ConsultarCustosPorPedidosCasoDeUso,
    ConsultarDisponibilidadeNiveisCasoDeUso,
    ConsultarEstadoTentativaCasoDeUso,
    ConsultarTentativaCasoDeUso,
    DefinirPrioridadeProvedorCasoDeUso,
    DesativarProvedorCasoDeUso,
    EncerrarTentativaPeloProvedorCasoDeUso,
    GerarTokenWebhookOnlineSimCasoDeUso,
    LimparCodigosAntigosCasoDeUso,
    ListarProvedoresCasoDeUso,
    ListarTentativasDoPedidoCasoDeUso,
    ListarTentativasCasoDeUso,
    PedirNovoSmsCasoDeUso,
    ReceberWebhookChipSmsCasoDeUso,
    ReceberWebhookOnlineSimCasoDeUso,
    RegistrarCodigoCasoDeUso,
    RegistrarCotacaoDolarCasoDeUso,
    RegistrarFalhaProvedorCasoDeUso,
    RegistrarSucessoProvedorCasoDeUso,
    SolicitarNumeroCasoDeUso,
    VarrerTentativasCasoDeUso,
    SolicitarAtualizacaoSaldoCasoDeUso,
    ResumirProvedoresPeriodoCasoDeUso,
    ResumirTentativasPorPedidosCasoDeUso,
    AgendadorRotinasProvedores,
    ConsultaProvedoresProcessador,
    OfertasProvedoresProcessador,
    SaldoProvedoresProcessador,
    ManutencaoProvedoresProcessador,
  ],
  exports: [
    SolicitarNumeroCasoDeUso,
    CancelarTentativaCasoDeUso,
    ConcluirTentativaCasoDeUso,
    PedirNovoSmsCasoDeUso,
    ConsultarTentativaCasoDeUso,
    ConsultarDisponibilidadeNiveisCasoDeUso,
    ListarTentativasDoPedidoCasoDeUso,
    ConfigurarProvedorCasoDeUso,
    AtivarProvedorCasoDeUso,
    DesativarProvedorCasoDeUso,
    DefinirPrioridadeProvedorCasoDeUso,
    ListarProvedoresCasoDeUso,
    RegistrarCotacaoDolarCasoDeUso,
    ConsultarCotacaoVigenteCasoDeUso,
    GerarTokenWebhookOnlineSimCasoDeUso,
    ListarTentativasCasoDeUso,
    ConsultarCustosPorPedidosCasoDeUso,
    AtualizarSaldosCasoDeUso,
    // Plataforma (spec 010).
    SolicitarAtualizacaoSaldoCasoDeUso,
    ResumirProvedoresPeriodoCasoDeUso,
    ResumirTentativasPorPedidosCasoDeUso,
  ],
})
export class ProvedoresModulo {}
