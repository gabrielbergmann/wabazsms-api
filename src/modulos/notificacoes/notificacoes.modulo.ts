import { BullModule } from '@nestjs/bullmq';
import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../../compartilhado/infraestrutura/config/ambiente.esquema';
import { IdentidadeModulo } from '../identidade/identidade.modulo';
import { OrganizacoesModulo } from '../organizacoes/organizacoes.modulo';
import { AbrirFluxoEventosCasoDeUso } from './aplicacao/casos-de-uso/abrir-fluxo-eventos.caso-de-uso';
import { CriarNotificacaoCasoDeUso } from './aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import { EnfileirarEmailCasoDeUso } from './aplicacao/casos-de-uso/enfileirar-email.caso-de-uso';
import { EnviarEmailCasoDeUso } from './aplicacao/casos-de-uso/enviar-email.caso-de-uso';
import { LimparNotificacoesAntigasCasoDeUso } from './aplicacao/casos-de-uso/limpar-notificacoes-antigas.caso-de-uso';
import { ListarNotificacoesCasoDeUso } from './aplicacao/casos-de-uso/listar-notificacoes.caso-de-uso';
import { MarcarNotificacaoLidaCasoDeUso } from './aplicacao/casos-de-uso/marcar-notificacao-lida.caso-de-uso';
import { MarcarTodasNotificacoesLidasCasoDeUso } from './aplicacao/casos-de-uso/marcar-todas-notificacoes-lidas.caso-de-uso';
import { MARCA_EMAIL, type MarcaEmail } from './aplicacao/marca-email';
import { OPCOES_NOTIFICACOES, type OpcoesNotificacoes } from './aplicacao/opcoes-notificacoes';
import { DESTINATARIOS_PORTA } from './aplicacao/portas/destinatarios.porta';
import { FILA_EMAIL } from './aplicacao/portas/fila-email.porta';
import { NOTIFICACAO_REPOSITORIO } from './aplicacao/portas/notificacao.repositorio';
import { VALIDADOR_SESSAO } from './aplicacao/portas/validador-sessao.porta';
import { EventosControlador } from './apresentacao/eventos.controlador';
import { NotificacoesControlador } from './apresentacao/notificacoes.controlador';
import { DestinatariosAdaptador } from './infraestrutura/adaptadores/destinatarios.adaptador';
import { ValidadorSessaoAdaptador } from './infraestrutura/adaptadores/validador-sessao.adaptador';
import { EnviarEmailProcessador } from './infraestrutura/enviar-email.processador';
import { FILA_NOTIFICACOES_EMAIL, FilaEmailBullmq } from './infraestrutura/fila-email.bullmq';
import {
  AgendadorManutencaoNotificacoes,
  FILA_NOTIFICACOES_MANUTENCAO,
  ManutencaoNotificacoesProcessador,
} from './infraestrutura/filas/manutencao-notificacoes.processador';
import { NotificacaoRepositorioPrisma } from './infraestrutura/notificacao.repositorio.prisma';

type Config = ConfigService<Ambiente, true>;

export const CASOS_DE_USO_NOTIFICACOES = [
  AbrirFluxoEventosCasoDeUso,
  CriarNotificacaoCasoDeUso,
  LimparNotificacoesAntigasCasoDeUso,
  ListarNotificacoesCasoDeUso,
  MarcarNotificacaoLidaCasoDeUso,
  MarcarTodasNotificacoesLidasCasoDeUso,
];

function opcoesNotificacoes(config: Config): OpcoesNotificacoes {
  return {
    sseBatimentoSegundos: config.get('SSE_HEARTBEAT_SEGUNDOS', { infer: true }),
    retencaoDias: config.get('NOTIFICACOES_RETENCAO_DIAS', { infer: true }),
  };
}

/** O símbolo do e-mail é servido pelo app (`wabazsms-app/public/email/logo.png`). */
function marcaEmail(config: Config): MarcaEmail {
  return { logoUrl: new URL('/email/logo.png', config.get('APP_URL', { infer: true })).toString() };
}

/**
 * Notificações: e-mail transacional (spec 002, fila `notificacoes-email`) e, na spec 003,
 * notificações no app, limpeza diária (fila `notificacoes-manutencao`) e o SSE
 * `GET /v1/eventos`. Depende de identidade e organizacoes (destinatários e revalidação da
 * sessão), que dependem deste módulo para o e-mail: daí o `forwardRef` (ADR-002.16).
 */
@Module({
  imports: [
    BullModule.registerQueue(
      { name: FILA_NOTIFICACOES_EMAIL },
      { name: FILA_NOTIFICACOES_MANUTENCAO },
    ),
    forwardRef(() => IdentidadeModulo),
    forwardRef(() => OrganizacoesModulo),
  ],
  controllers: [NotificacoesControlador, EventosControlador],
  providers: [
    EnfileirarEmailCasoDeUso,
    EnviarEmailCasoDeUso,
    EnviarEmailProcessador,
    { provide: FILA_EMAIL, useClass: FilaEmailBullmq },
    ...CASOS_DE_USO_NOTIFICACOES,
    { provide: OPCOES_NOTIFICACOES, inject: [ConfigService], useFactory: opcoesNotificacoes },
    { provide: MARCA_EMAIL, inject: [ConfigService], useFactory: marcaEmail },
    { provide: NOTIFICACAO_REPOSITORIO, useClass: NotificacaoRepositorioPrisma },
    { provide: DESTINATARIOS_PORTA, useClass: DestinatariosAdaptador },
    { provide: VALIDADOR_SESSAO, useClass: ValidadorSessaoAdaptador },
    AgendadorManutencaoNotificacoes,
    ManutencaoNotificacoesProcessador,
  ],
  exports: [EnfileirarEmailCasoDeUso, CriarNotificacaoCasoDeUso],
})
export class NotificacoesModulo {}
