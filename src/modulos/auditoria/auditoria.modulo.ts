import { Global, Module } from '@nestjs/common';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../compartilhado/aplicacao/registrador-auditoria.porta';
import { AUDITORIA_REPOSITORIO } from './aplicacao/auditoria.repositorio';
import { RegistrarAuditoriaCasoDeUso } from './aplicacao/registrar-auditoria.caso-de-uso';
import { AuditoriaRepositorioPrisma } from './infraestrutura/auditoria.repositorio.prisma';

/**
 * Auditoria (RF28). Global: qualquer módulo injeta `@Inject(REGISTRADOR_AUDITORIA)` e chama
 * `registrar(...)` dentro da própria transação.
 */
@Global()
@Module({
  providers: [
    RegistrarAuditoriaCasoDeUso,
    { provide: AUDITORIA_REPOSITORIO, useClass: AuditoriaRepositorioPrisma },
    {
      provide: REGISTRADOR_AUDITORIA,
      inject: [RegistrarAuditoriaCasoDeUso],
      useFactory: (casoDeUso: RegistrarAuditoriaCasoDeUso): RegistradorAuditoria => ({
        registrar: (entrada) => casoDeUso.executar(entrada),
      }),
    },
  ],
  exports: [REGISTRADOR_AUDITORIA],
})
export class AuditoriaModulo {}
