import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Ambiente } from '../config/ambiente.esquema';
import { opcoesRedisDaUrl } from '../redis/opcoes-redis';

const UM_DIA_SEGUNDOS = 86_400;

/**
 * Conexão raiz do BullMQ (ADR-001.21 da spec 001). Cada módulo registra as próprias filas com
 * `BullModule.registerQueue({ name })` e sobrescreve as opções por fila quando a spec pedir.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Ambiente, true>) => ({
        connection: opcoesRedisDaUrl(config.get('REDIS_URL', { infer: true })),
        prefix: 'bull',
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 2000, jitter: 0.5 },
          removeOnComplete: { age: UM_DIA_SEGUNDOS, count: 1000 },
          removeOnFail: { age: 7 * UM_DIA_SEGUNDOS },
        },
      }),
    }),
  ],
})
export class FilasModulo {}
