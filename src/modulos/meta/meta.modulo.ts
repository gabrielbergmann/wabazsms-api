import { BullModule } from '@nestjs/bullmq';
import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { NotificacoesModulo } from '../notificacoes/notificacoes.modulo';
import { PedidosModulo } from '../pedidos/pedidos.modulo';
import { AgendarSincronizacoesCasoDeUso } from './aplicacao/casos-de-uso/agendar-sincronizacoes.caso-de-uso';
import { AvancarAtivacaoWabaCasoDeUso } from './aplicacao/casos-de-uso/avancar-ativacao-waba.caso-de-uso';
import { ConectarBmCasoDeUso } from './aplicacao/casos-de-uso/conectar-bm.caso-de-uso';
import { DesconectarBmCasoDeUso } from './aplicacao/casos-de-uso/desconectar-bm.caso-de-uso';
import { ListarAtivacoesWabaCasoDeUso } from './aplicacao/casos-de-uso/listar-ativacoes-waba.caso-de-uso';
import { ListarBmsCasoDeUso } from './aplicacao/casos-de-uso/listar-bms.caso-de-uso';
import { ListarNumerosWabaCasoDeUso } from './aplicacao/casos-de-uso/listar-numeros-waba.caso-de-uso';
import { ListarWabasCasoDeUso } from './aplicacao/casos-de-uso/listar-wabas.caso-de-uso';
import { MarcarBmExigeReautorizacaoCasoDeUso } from './aplicacao/casos-de-uso/marcar-bm-exige-reautorizacao.caso-de-uso';
import { ObterAtivacaoWabaCasoDeUso } from './aplicacao/casos-de-uso/obter-ativacao-waba.caso-de-uso';
import { ObterBmCasoDeUso } from './aplicacao/casos-de-uso/obter-bm.caso-de-uso';
import { ObterConfiguracaoMetaCasoDeUso } from './aplicacao/casos-de-uso/obter-configuracao-meta.caso-de-uso';
import { PrepararAtivacaoWabaCasoDeUso } from './aplicacao/casos-de-uso/preparar-ativacao-waba.caso-de-uso';
import { ProcessarWebhookMetaCasoDeUso } from './aplicacao/casos-de-uso/processar-webhook-meta.caso-de-uso';
import { ReceberWebhookMetaCasoDeUso } from './aplicacao/casos-de-uso/receber-webhook-meta.caso-de-uso';
import { SinalizarAtivacaoPedidoCasoDeUso } from './aplicacao/casos-de-uso/sinalizar-ativacao-pedido.caso-de-uso';
import { SincronizarBmCasoDeUso } from './aplicacao/casos-de-uso/sincronizar-bm.caso-de-uso';
import { SolicitarSincronizacaoBmCasoDeUso } from './aplicacao/casos-de-uso/solicitar-sincronizacao-bm.caso-de-uso';
import { VarrerAtivacoesPendentesCasoDeUso } from './aplicacao/casos-de-uso/varrer-ativacoes-pendentes.caso-de-uso';
import { VerPinAtivacaoCasoDeUso } from './aplicacao/casos-de-uso/ver-pin-ativacao.caso-de-uso';
import { VerificarWebhookMetaCasoDeUso } from './aplicacao/casos-de-uso/verificar-webhook-meta.caso-de-uso';
import { OPCOES_META, type OpcoesMeta } from './aplicacao/opcoes-meta';
import { AGENDADOR_META } from './aplicacao/portas/agendador-meta.porta';
import { ATIVACAO_WABA_REPOSITORIO } from './aplicacao/portas/ativacao-waba.repositorio';
import { BM_META_REPOSITORIO } from './aplicacao/portas/bm-meta.repositorio';
import { GERADOR_PIN } from './aplicacao/portas/gerador-pin.porta';
import { META_GRAPH, type MetaGraphPorta } from './aplicacao/portas/meta-graph.porta';
import { NOTIFICADOR_META } from './aplicacao/portas/notificador-meta.porta';
import { NUMERO_WABA_REPOSITORIO } from './aplicacao/portas/numero-waba.repositorio';
import { PEDIDOS_CONSULTA } from './aplicacao/portas/pedidos-consulta.porta';
import { WABA_META_REPOSITORIO } from './aplicacao/portas/waba-meta.repositorio';
import {
  ASSINATURA_WEBHOOK_META,
  DEDUPLICADOR_WEBHOOK_META,
} from './aplicacao/portas/webhook-meta.porta';
import { MetaControlador } from './apresentacao/meta.controlador';
import { MetaWebhookControlador } from './apresentacao/meta-webhook.controlador';
import { NotificadorMetaAdaptador } from './infraestrutura/adaptadores/notificador-meta.adaptador';
import { PedidosConsultaAdaptador } from './infraestrutura/adaptadores/pedidos-consulta.adaptador';
import { OuvintesPedidosMeta } from './infraestrutura/eventos/ouvintes-pedidos';
import { AgendadorMetaBullmq } from './infraestrutura/filas/agendador-meta.bullmq';
import {
  FILA_META_ATIVACAO,
  FILA_META_SINCRONIZACAO,
  FILA_META_WEBHOOKS,
  OPCOES_FILAS_META,
  type OpcoesFilasMeta,
} from './infraestrutura/filas/filas-meta';
import {
  AgendadorRotinasMeta,
  AtivacaoMetaProcessador,
  SincronizacaoMetaProcessador,
  WebhooksMetaProcessador,
} from './infraestrutura/filas/meta.processadores';
import { MetaGraphAdaptador } from './infraestrutura/graph/meta-graph.adaptador';
import { AtivacaoWabaRepositorioPrisma } from './infraestrutura/persistencia/ativacao-waba.repositorio.prisma';
import { BmMetaRepositorioPrisma } from './infraestrutura/persistencia/bm-meta.repositorio.prisma';
import { NumeroWabaRepositorioPrisma } from './infraestrutura/persistencia/numero-waba.repositorio.prisma';
import { WabaMetaRepositorioPrisma } from './infraestrutura/persistencia/waba-meta.repositorio.prisma';
import { DeduplicadorWebhookMetaRedis } from './infraestrutura/redis/deduplicador-webhook-meta.redis';
import { AssinaturaWebhookMetaCripto } from './infraestrutura/seguranca/assinatura-webhook-meta.cripto';
import { GeradorPinCripto } from './infraestrutura/seguranca/gerador-pin.cripto';

type Config = ConfigService<Ambiente, true>;

/**
 * Variável opcional do ambiente: o `ConfigService` validado a tipa como `string`, mas ela pode
 * faltar (integração desativada).
 */
function opcional(valor: string | undefined): string | null {
  return valor ?? null;
}

/** As três credenciais vêm todas ou nenhuma (validação do ambiente); sem elas, desativado. */
export function opcoesMeta(config: Config): OpcoesMeta {
  const appId = opcional(config.get('META_APP_ID', { infer: true }));
  const configId = opcional(config.get('META_CONFIG_ID', { infer: true }));
  const habilitado =
    appId !== null &&
    configId !== null &&
    opcional(config.get('META_APP_SECRET', { infer: true })) !== null;
  return {
    habilitado,
    appId,
    configId,
    graphVersao: config.get('META_GRAPH_VERSAO', { infer: true }),
    embeddedSignupVersao: config.get('META_EMBEDDED_SIGNUP_VERSAO', { infer: true }),
    tokenVerificacaoWebhook: opcional(
      config.get('META_WEBHOOK_TOKEN_VERIFICACAO', { infer: true }),
    ),
    sincronizacaoIntervaloMinimoMs: config.get('META_SINCRONIZACAO_INTERVALO_MINIMO_MS', {
      infer: true,
    }),
    ativacaoTentativas: config.get('META_ATIVACAO_TENTATIVAS', { infer: true }),
    ativacaoPrazoMaximoMs: config.get('META_ATIVACAO_PRAZO_MAXIMO_MS', { infer: true }),
  };
}

function opcoesFilas(config: Config): OpcoesFilasMeta {
  return {
    sincronizacaoIntervaloMs: config.get('META_SINCRONIZACAO_INTERVALO_MS', { infer: true }),
    varreduraIntervaloMs: config.get('META_ATIVACAO_VARREDURA_MS', { infer: true }),
  };
}

function metaGraph(config: Config, logger: PinoLogger): MetaGraphPorta {
  logger.setContext(MetaGraphAdaptador.name);
  return new MetaGraphAdaptador(
    {
      urlBase: config.get('META_GRAPH_URL_BASE', { infer: true }),
      versao: config.get('META_GRAPH_VERSAO', { infer: true }),
      appId: opcional(config.get('META_APP_ID', { infer: true })),
      appSecret: opcional(config.get('META_APP_SECRET', { infer: true })),
      timeoutMs: config.get('META_HTTP_TEMPO_LIMITE_MS', { infer: true }),
    },
    logger,
  );
}

/**
 * Integração com a Meta (spec 007): BMs pelo Embedded Signup, WABAs, números, webhook e a
 * ativação do número comprado na WABA. Exporta `PrepararAtivacaoWaba` para a 006, que a chama
 * na criação do pedido; lê o pedido pelo caso de uso da 006 (por isso o `forwardRef`).
 */
@Module({
  imports: [
    forwardRef(() => PedidosModulo),
    NotificacoesModulo,
    BullModule.registerQueue(
      { name: FILA_META_SINCRONIZACAO },
      { name: FILA_META_ATIVACAO },
      { name: FILA_META_WEBHOOKS },
    ),
  ],
  controllers: [MetaControlador, MetaWebhookControlador],
  providers: [
    { provide: OPCOES_META, inject: [ConfigService], useFactory: opcoesMeta },
    { provide: OPCOES_FILAS_META, inject: [ConfigService], useFactory: opcoesFilas },
    { provide: META_GRAPH, inject: [ConfigService, PinoLogger], useFactory: metaGraph },
    {
      provide: ASSINATURA_WEBHOOK_META,
      inject: [ConfigService],
      useFactory: (config: Config) =>
        new AssinaturaWebhookMetaCripto(opcional(config.get('META_APP_SECRET', { infer: true }))),
    },
    { provide: GERADOR_PIN, useValue: new GeradorPinCripto() },
    { provide: BM_META_REPOSITORIO, useClass: BmMetaRepositorioPrisma },
    { provide: WABA_META_REPOSITORIO, useClass: WabaMetaRepositorioPrisma },
    { provide: NUMERO_WABA_REPOSITORIO, useClass: NumeroWabaRepositorioPrisma },
    { provide: ATIVACAO_WABA_REPOSITORIO, useClass: AtivacaoWabaRepositorioPrisma },
    { provide: AGENDADOR_META, useClass: AgendadorMetaBullmq },
    { provide: DEDUPLICADOR_WEBHOOK_META, useClass: DeduplicadorWebhookMetaRedis },
    { provide: NOTIFICADOR_META, useClass: NotificadorMetaAdaptador },
    { provide: PEDIDOS_CONSULTA, useClass: PedidosConsultaAdaptador },
    ObterConfiguracaoMetaCasoDeUso,
    ConectarBmCasoDeUso,
    ListarBmsCasoDeUso,
    ObterBmCasoDeUso,
    ListarWabasCasoDeUso,
    ListarNumerosWabaCasoDeUso,
    SolicitarSincronizacaoBmCasoDeUso,
    AgendarSincronizacoesCasoDeUso,
    SincronizarBmCasoDeUso,
    MarcarBmExigeReautorizacaoCasoDeUso,
    DesconectarBmCasoDeUso,
    PrepararAtivacaoWabaCasoDeUso,
    SinalizarAtivacaoPedidoCasoDeUso,
    AvancarAtivacaoWabaCasoDeUso,
    VarrerAtivacoesPendentesCasoDeUso,
    ObterAtivacaoWabaCasoDeUso,
    ListarAtivacoesWabaCasoDeUso,
    VerPinAtivacaoCasoDeUso,
    VerificarWebhookMetaCasoDeUso,
    ReceberWebhookMetaCasoDeUso,
    ProcessarWebhookMetaCasoDeUso,
    OuvintesPedidosMeta,
    AgendadorRotinasMeta,
    SincronizacaoMetaProcessador,
    AtivacaoMetaProcessador,
    WebhooksMetaProcessador,
  ],
  exports: [
    PrepararAtivacaoWabaCasoDeUso,
    // Plataforma (spec 010): contagem de BMs e ativação no detalhe do pedido.
    ListarBmsCasoDeUso,
    ListarAtivacoesWabaCasoDeUso,
  ],
})
export class MetaModulo {}
