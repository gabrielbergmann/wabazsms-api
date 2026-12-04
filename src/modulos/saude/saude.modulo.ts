import { Module } from '@nestjs/common';
import { VERIFICADORES_SAUDE, type VerificadorSaude } from './aplicacao/verificador-saude.porta';
import { VerificarSaudeCasoDeUso } from './aplicacao/verificar-saude.caso-de-uso';
import { SaudeControlador } from './apresentacao/saude.controlador';
import { VerificadorBanco } from './infraestrutura/verificador-saude.prisma';
import { VerificadorRedis } from './infraestrutura/verificador-saude.redis';

@Module({
  controllers: [SaudeControlador],
  providers: [
    VerificadorBanco,
    VerificadorRedis,
    {
      provide: VERIFICADORES_SAUDE,
      inject: [VerificadorBanco, VerificadorRedis],
      useFactory: (banco: VerificadorBanco, redis: VerificadorRedis): VerificadorSaude[] => [
        banco,
        redis,
      ],
    },
    VerificarSaudeCasoDeUso,
  ],
})
export class SaudeModulo {}
