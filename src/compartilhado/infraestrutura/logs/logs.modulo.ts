import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import type { Ambiente } from '../config/ambiente.esquema';
import { criarOpcoesLog } from './opcoes-log';

/** Pino com requestId, contexto do usuário e redação (ADR-005 do PRD técnico). */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Ambiente, true>) =>
        criarOpcoesLog({
          LOG_NIVEL: config.get('LOG_NIVEL', { infer: true }),
          LOG_LEGIVEL: config.get('LOG_LEGIVEL', { infer: true }),
        }),
    }),
  ],
})
export class LogsModulo {}
