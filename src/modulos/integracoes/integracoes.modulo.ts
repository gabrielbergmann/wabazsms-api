import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { CarteiraModulo } from '../carteira/carteira.modulo';
import { IdentidadeModulo } from '../identidade/identidade.modulo';
import { NotificacoesModulo } from '../notificacoes/notificacoes.modulo';
import { OrganizacoesModulo } from '../organizacoes/organizacoes.modulo';
import { PedidosModulo } from '../pedidos/pedidos.modulo';
import { AtualizarWebhookCasoDeUso } from './aplicacao/casos-de-uso/atualizar-webhook.caso-de-uso';
import { AutenticarChaveApiCasoDeUso } from './aplicacao/casos-de-uso/autenticar-chave-api.caso-de-uso';
import { CancelarPedidoPublicoCasoDeUso } from './aplicacao/casos-de-uso/cancelar-pedido-publico.caso-de-uso';
import { ConsultarPrecosPublicosCasoDeUso } from './aplicacao/casos-de-uso/consultar-precos-publicos.caso-de-uso';
import { ConsultarSaldoPublicoCasoDeUso } from './aplicacao/casos-de-uso/consultar-saldo-publico.caso-de-uso';
import { CriarChaveApiCasoDeUso } from './aplicacao/casos-de-uso/criar-chave-api.caso-de-uso';
import { CriarPedidoPublicoCasoDeUso } from './aplicacao/casos-de-uso/criar-pedido-publico.caso-de-uso';
import { CriarWebhookCasoDeUso } from './aplicacao/casos-de-uso/criar-webhook.caso-de-uso';
import { EntregarWebhookCasoDeUso } from './aplicacao/casos-de-uso/entregar-webhook.caso-de-uso';
import { LimparEntregasAntigasCasoDeUso } from './aplicacao/casos-de-uso/limpar-entregas-antigas.caso-de-uso';
import { ListarChavesApiCasoDeUso } from './aplicacao/casos-de-uso/listar-chaves-api.caso-de-uso';
import { ListarEntregasWebhookCasoDeUso } from './aplicacao/casos-de-uso/listar-entregas-webhook.caso-de-uso';
import { ListarPedidosPublicosCasoDeUso } from './aplicacao/casos-de-uso/listar-pedidos-publicos.caso-de-uso';
import { ListarWebhooksCasoDeUso } from './aplicacao/casos-de-uso/listar-webhooks.caso-de-uso';
import { ObterEntregaWebhookCasoDeUso } from './aplicacao/casos-de-uso/obter-entrega-webhook.caso-de-uso';
import { ObterPedidoPublicoCasoDeUso } from './aplicacao/casos-de-uso/obter-pedido-publico.caso-de-uso';
import { ObterWebhookCasoDeUso } from './aplicacao/casos-de-uso/obter-webhook.caso-de-uso';
import { ReenviarEntregaWebhookCasoDeUso } from './aplicacao/casos-de-uso/reenviar-entrega-webhook.caso-de-uso';
import { RegistrarEventoParaWebhooksCasoDeUso } from './aplicacao/casos-de-uso/registrar-evento-para-webhooks.caso-de-uso';
import { RemoverWebhookCasoDeUso } from './aplicacao/casos-de-uso/remover-webhook.caso-de-uso';
import { RevogarChaveApiCasoDeUso } from './aplicacao/casos-de-uso/revogar-chave-api.caso-de-uso';
import { RotacionarSegredoWebhookCasoDeUso } from './aplicacao/casos-de-uso/rotacionar-segredo-webhook.caso-de-uso';
import { SolicitarNovoSmsPublicoCasoDeUso } from './aplicacao/casos-de-uso/solicitar-novo-sms-publico.caso-de-uso';
import { TestarWebhookCasoDeUso } from './aplicacao/casos-de-uso/testar-webhook.caso-de-uso';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from './aplicacao/opcoes-integracoes';
import { ACESSO_ORGANIZACAO } from './aplicacao/portas/acesso-organizacao.porta';
import { AGENDADOR_WEBHOOKS } from './aplicacao/portas/agendador-webhooks.porta';
import { ASSINADOR_WEBHOOK } from './aplicacao/portas/assinador-webhook.porta';
import { CARTEIRA_INTEGRACOES } from './aplicacao/portas/carteira-integracoes.porta';
import { CHAVE_API_REPOSITORIO } from './aplicacao/portas/chave-api.repositorio';
import { CLIENTE_HTTP_WEBHOOK } from './aplicacao/portas/cliente-http-webhook.porta';
import { CONTADOR_FALHAS_AUTENTICACAO } from './aplicacao/portas/contador-falhas-autenticacao.porta';
import { ENTREGA_WEBHOOK_REPOSITORIO } from './aplicacao/portas/entrega-webhook.repositorio';
import { NOTIFICADOR_INTEGRACOES } from './aplicacao/portas/notificador-integracoes.porta';
import { PEDIDOS_INTEGRACOES } from './aplicacao/portas/pedidos-integracoes.porta';
import { SEGREDOS_INTEGRACOES } from './aplicacao/portas/segredos-integracoes.porta';
import { USUARIOS_INTEGRACOES } from './aplicacao/portas/usuarios-integracoes.porta';
import { VALIDADOR_DESTINO } from './aplicacao/portas/validador-destino.porta';
import { WEBHOOK_SAIDA_REPOSITORIO } from './aplicacao/portas/webhook-saida.repositorio';
import { ChavesApiControlador } from './apresentacao/chaves-api.controlador';
import { GuardaChaveApi } from './apresentacao/guarda-chave-api';
import { PublicaCarteiraControlador } from './apresentacao/publica-carteira.controlador';
import { PublicaPedidosControlador } from './apresentacao/publica-pedidos.controlador';
import { PublicaPrecosControlador } from './apresentacao/publica-precos.controlador';
import { WebhooksControlador } from './apresentacao/webhooks.controlador';
import { AcessoOrganizacaoAdaptador } from './infraestrutura/adaptadores/acesso-organizacao.adaptador';
import { CarteiraIntegracoesAdaptador } from './infraestrutura/adaptadores/carteira-integracoes.adaptador';
import { NotificadorIntegracoesAdaptador } from './infraestrutura/adaptadores/notificador-integracoes.adaptador';
import { PedidosIntegracoesAdaptador } from './infraestrutura/adaptadores/pedidos-integracoes.adaptador';
import { UsuariosIntegracoesAdaptador } from './infraestrutura/adaptadores/usuarios-integracoes.adaptador';
import { OuvintesWebhooks } from './infraestrutura/eventos/ouvintes-webhooks';
import { AgendadorWebhooksBullmq } from './infraestrutura/filas/agendador-webhooks.bullmq';
import { FILA_WEBHOOKS_ENTREGA } from './infraestrutura/filas/filas-integracoes';
import {
  AgendadorRotinasWebhooks,
  WebhooksProcessador,
} from './infraestrutura/filas/integracoes.processadores';
import { ClienteHttpWebhookNode } from './infraestrutura/http/cliente-http-webhook.node';
import { ChaveApiRepositorioPrisma } from './infraestrutura/persistencia/chave-api.repositorio.prisma';
import { EntregaWebhookRepositorioPrisma } from './infraestrutura/persistencia/entrega-webhook.repositorio.prisma';
import { WebhookSaidaRepositorioPrisma } from './infraestrutura/persistencia/webhook-saida.repositorio.prisma';
import { ContadorFalhasAutenticacaoRedis } from './infraestrutura/redis/contador-falhas-autenticacao.redis';
import { AssinadorWebhookHmac } from './infraestrutura/seguranca/assinador-webhook.hmac';
import { SegredosIntegracoesNode } from './infraestrutura/seguranca/segredos-integracoes.node';
import { ValidadorDestinoBlockList } from './infraestrutura/seguranca/validador-destino.blocklist';

type Config = ConfigService<Ambiente, true>;

/** Variáveis `API_*` e `WEBHOOKS_*` (spec 009); `https:` obrigatório só em produção (RF18). */
export function opcoesIntegracoes(config: Config): OpcoesIntegracoes {
  return {
    chavesMaximoPorOrganizacao: config.get('API_CHAVES_MAXIMO_POR_ORGANIZACAO', { infer: true }),
    falhasAutenticacaoPorMinuto: config.get('LIMITE_API_PUBLICA_FALHAS_POR_MINUTO', {
      infer: true,
    }),
    webhooksMaximoPorOrganizacao: config.get('WEBHOOKS_MAXIMO_POR_ORGANIZACAO', { infer: true }),
    webhooksTempoLimiteMs: config.get('WEBHOOKS_TEMPO_LIMITE_MS', { infer: true }),
    webhooksTentativas: config.get('WEBHOOKS_TENTATIVAS', { infer: true }),
    webhooksAtrasoInicialMs: config.get('WEBHOOKS_ATRASO_INICIAL_MS', { infer: true }),
    webhooksFalhasParaDesativar: config.get('WEBHOOKS_FALHAS_PARA_DESATIVAR', { infer: true }),
    webhooksRetencaoDias: config.get('WEBHOOKS_RETENCAO_DIAS', { infer: true }),
    webhooksConcorrencia: config.get('WEBHOOKS_CONCORRENCIA', { infer: true }),
    exigirHttps: config.get('NODE_ENV', { infer: true }) === 'production',
    redePrivadaPermitida: config.get('WEBHOOKS_PERMITIR_REDE_PRIVADA', { infer: true }),
  };
}

/**
 * API pública com chaves de API e webhooks de saída (spec 009). As rotas `/v1/publica` usam os
 * casos de uso exportados pela 006 (pedidos) e pela 004 (carteira) por adaptadores próprios;
 * o criador da chave é conferido pela 003 (organizações) e o nome dele vem da 002.
 */
@Module({
  imports: [
    PedidosModulo,
    CarteiraModulo,
    OrganizacoesModulo,
    IdentidadeModulo,
    NotificacoesModulo,
    BullModule.registerQueue({ name: FILA_WEBHOOKS_ENTREGA }),
  ],
  controllers: [
    ChavesApiControlador,
    WebhooksControlador,
    PublicaPedidosControlador,
    PublicaCarteiraControlador,
    PublicaPrecosControlador,
  ],
  providers: [
    { provide: OPCOES_INTEGRACOES, inject: [ConfigService], useFactory: opcoesIntegracoes },
    { provide: CHAVE_API_REPOSITORIO, useClass: ChaveApiRepositorioPrisma },
    { provide: WEBHOOK_SAIDA_REPOSITORIO, useClass: WebhookSaidaRepositorioPrisma },
    { provide: ENTREGA_WEBHOOK_REPOSITORIO, useClass: EntregaWebhookRepositorioPrisma },
    { provide: SEGREDOS_INTEGRACOES, useValue: new SegredosIntegracoesNode() },
    { provide: ASSINADOR_WEBHOOK, useValue: new AssinadorWebhookHmac() },
    { provide: VALIDADOR_DESTINO, useValue: new ValidadorDestinoBlockList() },
    { provide: CLIENTE_HTTP_WEBHOOK, useClass: ClienteHttpWebhookNode },
    { provide: CONTADOR_FALHAS_AUTENTICACAO, useClass: ContadorFalhasAutenticacaoRedis },
    { provide: AGENDADOR_WEBHOOKS, useClass: AgendadorWebhooksBullmq },
    { provide: ACESSO_ORGANIZACAO, useClass: AcessoOrganizacaoAdaptador },
    { provide: USUARIOS_INTEGRACOES, useClass: UsuariosIntegracoesAdaptador },
    { provide: NOTIFICADOR_INTEGRACOES, useClass: NotificadorIntegracoesAdaptador },
    { provide: PEDIDOS_INTEGRACOES, useClass: PedidosIntegracoesAdaptador },
    { provide: CARTEIRA_INTEGRACOES, useClass: CarteiraIntegracoesAdaptador },
    CriarChaveApiCasoDeUso,
    ListarChavesApiCasoDeUso,
    RevogarChaveApiCasoDeUso,
    AutenticarChaveApiCasoDeUso,
    CriarWebhookCasoDeUso,
    ListarWebhooksCasoDeUso,
    ObterWebhookCasoDeUso,
    AtualizarWebhookCasoDeUso,
    RotacionarSegredoWebhookCasoDeUso,
    RemoverWebhookCasoDeUso,
    TestarWebhookCasoDeUso,
    RegistrarEventoParaWebhooksCasoDeUso,
    EntregarWebhookCasoDeUso,
    ListarEntregasWebhookCasoDeUso,
    ObterEntregaWebhookCasoDeUso,
    ReenviarEntregaWebhookCasoDeUso,
    LimparEntregasAntigasCasoDeUso,
    CriarPedidoPublicoCasoDeUso,
    ObterPedidoPublicoCasoDeUso,
    ListarPedidosPublicosCasoDeUso,
    SolicitarNovoSmsPublicoCasoDeUso,
    CancelarPedidoPublicoCasoDeUso,
    ConsultarSaldoPublicoCasoDeUso,
    ConsultarPrecosPublicosCasoDeUso,
    GuardaChaveApi,
    OuvintesWebhooks,
    AgendadorRotinasWebhooks,
    WebhooksProcessador,
  ],
  // Plataforma (spec 010): contagem de chaves ativas no detalhe da organização.
  exports: [ListarChavesApiCasoDeUso],
})
export class IntegracoesModulo {}
