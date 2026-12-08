import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { RELOGIO, type Relogio } from '../../compartilhado/aplicacao/relogio.porta';
import { duracaoIsoEmSegundos } from '../../compartilhado/dominio/duracao-iso';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { CarteiraModulo } from '../carteira/carteira.modulo';
import { IdentidadeModulo } from '../identidade/identidade.modulo';
import { NotificacoesModulo } from '../notificacoes/notificacoes.modulo';
import { OrganizacoesModulo } from '../organizacoes/organizacoes.modulo';
import { ConciliarRecargaCasoDeUso } from './aplicacao/casos-de-uso/conciliar-recarga.caso-de-uso';
import { CriarRecargaCasoDeUso } from './aplicacao/casos-de-uso/criar-recarga.caso-de-uso';
import { ListarRecargasCasoDeUso } from './aplicacao/casos-de-uso/listar-recargas.caso-de-uso';
import { ResumirRecargasPeriodoCasoDeUso } from './aplicacao/casos-de-uso/resumir-recargas-periodo.caso-de-uso';
import { ObterRecargaCasoDeUso } from './aplicacao/casos-de-uso/obter-recarga.caso-de-uso';
import { ReceberNotificacaoMercadoPagoCasoDeUso } from './aplicacao/casos-de-uso/receber-notificacao-mercado-pago.caso-de-uso';
import { RecuperarCobrancaCasoDeUso } from './aplicacao/casos-de-uso/recuperar-cobranca.caso-de-uso';
import { SimularPagamentoCasoDeUso } from './aplicacao/casos-de-uso/simular-pagamento.caso-de-uso';
import { VarrerRecargasPendentesCasoDeUso } from './aplicacao/casos-de-uso/varrer-recargas-pendentes.caso-de-uso';
import { OPCOES_PAGAMENTOS, type OpcoesPagamentos } from './aplicacao/opcoes-pagamentos';
import { AVISOS_RECARGA } from './aplicacao/portas/avisos-recarga.porta';
import { CARTEIRA_PORTA } from './aplicacao/portas/carteira.porta';
import { FILA_CONCILIACAO } from './aplicacao/portas/fila-conciliacao.porta';
import { GATEWAY_PIX, type GatewayPixPorta } from './aplicacao/portas/gateway-pix.porta';
import { PIX_SIMULADO } from './aplicacao/portas/pix-simulado.porta';
import { RECARGA_REPOSITORIO } from './aplicacao/portas/recarga.repositorio';
import { USUARIOS_PAGAMENTOS } from './aplicacao/portas/usuarios.porta';
import { VALIDADOR_ASSINATURA_MERCADO_PAGO } from './aplicacao/portas/validador-assinatura.porta';
import { MercadoPagoWebhookControlador } from './apresentacao/mercado-pago-webhook.controlador';
import { RecargasControlador } from './apresentacao/recargas.controlador';
import {
  AvisosRecargaAdaptador,
  OPCOES_AVISOS_RECARGA,
  type OpcoesAvisosRecarga,
} from './infraestrutura/adaptadores/avisos-recarga.adaptador';
import { CarteiraAdaptador } from './infraestrutura/adaptadores/carteira.adaptador';
import { UsuariosAdaptador } from './infraestrutura/adaptadores/usuarios.adaptador';
import { FilaConciliacaoBullmq } from './infraestrutura/filas/fila-conciliacao.bullmq';
import {
  FILA_PAGAMENTOS_CONCILIACAO,
  OPCOES_FILAS_PAGAMENTOS,
  type OpcoesFilasPagamentos,
} from './infraestrutura/filas/filas-pagamentos';
import {
  AgendadorRotinasPagamentos,
  PagamentosProcessador,
} from './infraestrutura/filas/pagamentos.processador';
import { MercadoPagoAdaptador } from './infraestrutura/gateway/mercado-pago.adaptador';
import {
  ARMAZENAMENTO_PIX_SIMULADO,
  type ArmazenamentoPixSimulado,
  PixSimuladoAdaptador,
} from './infraestrutura/gateway/pix-simulado.adaptador';
import { ArmazenamentoPixSimuladoRedis } from './infraestrutura/gateway/pix-simulado.redis';
import { RecargaRepositorioPrisma } from './infraestrutura/persistencia/recarga.repositorio.prisma';
import { ValidadorAssinaturaMercadoPagoCripto } from './infraestrutura/seguranca/validador-assinatura-mercado-pago.cripto';

type Config = ConfigService<Ambiente, true>;

/** Variável que a validação do ambiente já exige quando o adaptador é o Mercado Pago. */
function exigida(valor: string | undefined, nome: string): string {
  if (valor === undefined)
    throw new Error(`${nome} é obrigatória com PAGAMENTOS_ADAPTADOR=mercado-pago`);
  return valor;
}

function opcoesPagamentos(config: Config): OpcoesPagamentos {
  return {
    adaptador:
      config.get('PAGAMENTOS_ADAPTADOR', { infer: true }) === 'mercado-pago'
        ? 'MERCADO_PAGO'
        : 'SIMULADO',
    webhookToleranciaSegundos: config.get('MERCADO_PAGO_WEBHOOK_TOLERANCIA_SEGUNDOS', {
      infer: true,
    }),
  };
}

function opcoesFilas(config: Config): OpcoesFilasPagamentos {
  return {
    varreduraIntervaloSegundos: config.get('PAGAMENTOS_VARREDURA_INTERVALO_SEGUNDOS', {
      infer: true,
    }),
  };
}

function opcoesAvisos(config: Config): OpcoesAvisosRecarga {
  return { appUrl: config.get('APP_URL', { infer: true }) };
}

function pixSimulado(
  armazenamento: ArmazenamentoPixSimulado,
  relogio: Relogio,
  config: Config,
): PixSimuladoAdaptador {
  const texto = config.get('MERCADO_PAGO_PIX_EXPIRACAO', { infer: true });
  const expiracao = duracaoIsoEmSegundos(texto);
  if (expiracao === null) throw new Error('MERCADO_PAGO_PIX_EXPIRACAO inválida');
  return new PixSimuladoAdaptador(armazenamento, relogio, expiracao);
}

/** O adaptador das recargas novas sai do ambiente; o simulado é proibido em produção (RF31). */
function gatewayPix(
  config: Config,
  simulado: PixSimuladoAdaptador,
  logger: PinoLogger,
): GatewayPixPorta {
  if (config.get('PAGAMENTOS_ADAPTADOR', { infer: true }) === 'simulado') return simulado;
  logger.setContext(MercadoPagoAdaptador.name);
  return new MercadoPagoAdaptador(
    {
      apiUrl: exigida(config.get('MERCADO_PAGO_API_URL', { infer: true }), 'MERCADO_PAGO_API_URL'),
      accessToken: exigida(
        config.get('MERCADO_PAGO_ACCESS_TOKEN', { infer: true }),
        'MERCADO_PAGO_ACCESS_TOKEN',
      ),
      aplicacaoId: exigida(
        config.get('MERCADO_PAGO_APLICACAO_ID', { infer: true }),
        'MERCADO_PAGO_APLICACAO_ID',
      ),
      pixExpiracao: config.get('MERCADO_PAGO_PIX_EXPIRACAO', { infer: true }),
      timeoutMs: config.get('MERCADO_PAGO_TIMEOUT_MS', { infer: true }),
    },
    logger,
  );
}

/**
 * Recarga Pix pelo Mercado Pago (spec 004): cobrança, webhook assinado, conciliação por
 * consulta e varredura, e o Pix simulado do ambiente local. Credita pela porta da carteira.
 */
@Module({
  imports: [
    CarteiraModulo,
    IdentidadeModulo,
    OrganizacoesModulo,
    NotificacoesModulo,
    BullModule.registerQueue({ name: FILA_PAGAMENTOS_CONCILIACAO }),
  ],
  controllers: [RecargasControlador, MercadoPagoWebhookControlador],
  providers: [
    { provide: OPCOES_PAGAMENTOS, inject: [ConfigService], useFactory: opcoesPagamentos },
    { provide: OPCOES_FILAS_PAGAMENTOS, inject: [ConfigService], useFactory: opcoesFilas },
    { provide: OPCOES_AVISOS_RECARGA, inject: [ConfigService], useFactory: opcoesAvisos },
    { provide: RECARGA_REPOSITORIO, useClass: RecargaRepositorioPrisma },
    { provide: FILA_CONCILIACAO, useClass: FilaConciliacaoBullmq },
    { provide: CARTEIRA_PORTA, useClass: CarteiraAdaptador },
    { provide: USUARIOS_PAGAMENTOS, useClass: UsuariosAdaptador },
    { provide: AVISOS_RECARGA, useClass: AvisosRecargaAdaptador },
    { provide: ARMAZENAMENTO_PIX_SIMULADO, useClass: ArmazenamentoPixSimuladoRedis },
    {
      provide: VALIDADOR_ASSINATURA_MERCADO_PAGO,
      inject: [ConfigService],
      useFactory: (config: Config) =>
        new ValidadorAssinaturaMercadoPagoCripto(
          config.get('MERCADO_PAGO_WEBHOOK_SEGREDO', { infer: true }),
        ),
    },
    {
      provide: PixSimuladoAdaptador,
      inject: [ARMAZENAMENTO_PIX_SIMULADO, RELOGIO, ConfigService],
      useFactory: pixSimulado,
    },
    { provide: PIX_SIMULADO, useExisting: PixSimuladoAdaptador },
    {
      provide: GATEWAY_PIX,
      inject: [ConfigService, PixSimuladoAdaptador, PinoLogger],
      useFactory: gatewayPix,
    },
    CriarRecargaCasoDeUso,
    ObterRecargaCasoDeUso,
    ListarRecargasCasoDeUso,
    ResumirRecargasPeriodoCasoDeUso,
    ReceberNotificacaoMercadoPagoCasoDeUso,
    ConciliarRecargaCasoDeUso,
    RecuperarCobrancaCasoDeUso,
    VarrerRecargasPendentesCasoDeUso,
    SimularPagamentoCasoDeUso,
    AgendadorRotinasPagamentos,
    PagamentosProcessador,
  ],
  exports: [ObterRecargaCasoDeUso, ListarRecargasCasoDeUso, ResumirRecargasPeriodoCasoDeUso],
})
export class PagamentosModulo {}
