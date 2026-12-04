import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ARMAZENAMENTO_OBJETOS } from './aplicacao/armazenamento-objetos.porta';
import { CIFRADOR } from './aplicacao/cifrador.porta';
import { ENVIADOR_EMAIL } from './aplicacao/enviador-email.porta';
import { GERADOR_ID } from './aplicacao/gerador-id.porta';
import { GERENCIADOR_TRANSACAO } from './aplicacao/gerenciador-transacao.porta';
import { CHAVE_IDEMPOTENCIA_REPOSITORIO } from './aplicacao/idempotencia/chave-idempotencia.repositorio';
import {
  OPCOES_IDEMPOTENCIA,
  type OpcoesIdempotencia,
  ServicoIdempotencia,
} from './aplicacao/idempotencia/servico-idempotencia';
import { LIMITADOR_REQUISICOES } from './aplicacao/limitador-requisicoes.porta';
import { PUBLICADOR_EVENTOS } from './aplicacao/publicador-eventos.porta';
import { RELOGIO } from './aplicacao/relogio.porta';
import { ASSINANTE_TEMPO_REAL, PUBLICADOR_TEMPO_REAL } from './aplicacao/tempo-real.porta';
import { FiltroProblemaDetalhado } from './apresentacao/erros/filtro-problema-detalhado';
import { IdentidadeRequisicao } from './apresentacao/identidade-requisicao';
import { InterceptorIdempotencia } from './apresentacao/idempotencia/interceptor-idempotencia';
import { InterceptorLimiteRequisicoes } from './apresentacao/limites/interceptor-limite-requisicoes';
import { GuardaOrigem } from './apresentacao/seguranca/guarda-origem';
import { ArmazenamentoS3 } from './infraestrutura/armazenamento/armazenamento-s3';
import { criarClienteS3 } from './infraestrutura/armazenamento/armazenamento.fabrica';
import type { Ambiente } from './infraestrutura/config/ambiente.esquema';
import { ConfigModulo } from './infraestrutura/config/config.modulo';
import { CifradorAesGcm } from './infraestrutura/criptografia/cifrador-aes-gcm';
import { criarEnviadorEmail } from './infraestrutura/email/email.fabrica';
import { PublicadorEventosNest } from './infraestrutura/eventos/publicador-eventos-nest';
import { FilasModulo } from './infraestrutura/filas/filas.modulo';
import { ChaveIdempotenciaRepositorioPrisma } from './infraestrutura/idempotencia/chave-idempotencia.repositorio.prisma';
import {
  AgendadorManutencao,
  FILA_MANUTENCAO,
  ManutencaoProcessador,
} from './infraestrutura/idempotencia/manutencao.processador';
import { GeradorIdUuidV7 } from './infraestrutura/identificadores/gerador-id-uuid-v7';
import { RelogioSistema } from './infraestrutura/identificadores/relogio-sistema';
import { LimitadorRequisicoesRedis } from './infraestrutura/limites/limitador-requisicoes.redis';
import { LogsModulo } from './infraestrutura/logs/logs.modulo';
import { PrismaServico } from './infraestrutura/prisma/prisma.servico';
import { TransacaoPrisma } from './infraestrutura/prisma/transacao.prisma';
import { RedisModulo } from './infraestrutura/redis/redis.modulo';
import { HubTempoRealRedis } from './infraestrutura/tempo-real/hub-tempo-real.redis';

/**
 * Infraestrutura transversal (spec 001), global: os módulos de negócio injetam as portas pelos
 * tokens (`@Inject(GERADOR_ID)`, `@Inject(GERENCIADOR_TRANSACAO)`, ...) sem importar nada.
 */
@Global()
@Module({
  imports: [
    ConfigModulo,
    LogsModulo,
    RedisModulo,
    FilasModulo,
    EventEmitterModule.forRoot({ wildcard: false, ignoreErrors: false }),
    BullModule.registerQueue({ name: FILA_MANUTENCAO }),
  ],
  providers: [
    PrismaServico,
    TransacaoPrisma,
    { provide: GERENCIADOR_TRANSACAO, useExisting: TransacaoPrisma },
    { provide: GERADOR_ID, useClass: GeradorIdUuidV7 },
    { provide: RELOGIO, useClass: RelogioSistema },
    {
      provide: CIFRADOR,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Ambiente, true>) =>
        new CifradorAesGcm(
          config.get('CHAVE_MESTRA', { infer: true }),
          config.get('CHAVE_MESTRA_VERSAO', { infer: true }),
        ),
    },
    { provide: PUBLICADOR_EVENTOS, useClass: PublicadorEventosNest },
    HubTempoRealRedis,
    { provide: PUBLICADOR_TEMPO_REAL, useExisting: HubTempoRealRedis },
    { provide: ASSINANTE_TEMPO_REAL, useExisting: HubTempoRealRedis },
    { provide: ENVIADOR_EMAIL, inject: [ConfigService], useFactory: criarEnviadorEmail },
    {
      provide: ARMAZENAMENTO_OBJETOS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Ambiente, true>) =>
        new ArmazenamentoS3(criarClienteS3(config), config.get('S3_BUCKET', { infer: true })),
    },
    { provide: LIMITADOR_REQUISICOES, useClass: LimitadorRequisicoesRedis },
    { provide: CHAVE_IDEMPOTENCIA_REPOSITORIO, useClass: ChaveIdempotenciaRepositorioPrisma },
    {
      provide: OPCOES_IDEMPOTENCIA,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Ambiente, true>): OpcoesIdempotencia => ({
        validadeHoras: config.get('IDEMPOTENCIA_VALIDADE_HORAS', { infer: true }),
        travaSegundos: config.get('IDEMPOTENCIA_TRAVA_SEGUNDOS', { infer: true }),
      }),
    },
    ServicoIdempotencia,
    AgendadorManutencao,
    ManutencaoProcessador,
    IdentidadeRequisicao,
    { provide: APP_FILTER, useClass: FiltroProblemaDetalhado },
    { provide: APP_GUARD, useClass: GuardaOrigem },
    // Ordem importa: o limite é contado antes de reservar a chave de idempotência.
    { provide: APP_INTERCEPTOR, useClass: InterceptorLimiteRequisicoes },
    { provide: APP_INTERCEPTOR, useClass: InterceptorIdempotencia },
  ],
  exports: [
    PrismaServico,
    TransacaoPrisma,
    GERENCIADOR_TRANSACAO,
    GERADOR_ID,
    RELOGIO,
    CIFRADOR,
    PUBLICADOR_EVENTOS,
    PUBLICADOR_TEMPO_REAL,
    ASSINANTE_TEMPO_REAL,
    ENVIADOR_EMAIL,
    ARMAZENAMENTO_OBJETOS,
    LIMITADOR_REQUISICOES,
    ServicoIdempotencia,
    IdentidadeRequisicao,
  ],
})
export class CompartilhadoModulo {}
