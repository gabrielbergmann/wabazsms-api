import { Global, Module } from '@nestjs/common';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../compartilhado/aplicacao/registrador-auditoria.porta';
import { AUDITORIA_REPOSITORIO } from './aplicacao/auditoria.repositorio';
import { ListarAuditoriaCasoDeUso } from './aplicacao/listar-auditoria.caso-de-uso';
import { RegistrarAuditoriaCasoDeUso } from './aplicacao/registrar-auditoria.caso-de-uso';
import { AuditoriaRepositorioPrisma } from './infraestrutura/auditoria.repositorio.prisma';

/**
 * Auditoria (RF28). Global: qualquer módulo injeta `@Inject(REGISTRADOR_AUDITORIA)` e chama
 * `registrar(...)` dentro da própria transação. A consulta (`ListarAuditoriaCasoDeUso`) é só
 * da plataforma (spec 010).
 */
@Global()
@Module({
  providers: [
    RegistrarAuditoriaCasoDeUso,
    ListarAuditoriaCasoDeUso,
    { provide: AUDITORIA_REPOSITORIO, useClass: AuditoriaRepositorioPrisma },
    {
      provide: REGISTRADOR_AUDITORIA,
      inject: [RegistrarAuditoriaCasoDeUso],
      useFactory: (casoDeUso: RegistrarAuditoriaCasoDeUso): RegistradorAuditoria => ({
        registrar: (entrada) => casoDeUso.executar(entrada),
      }),
    },
  ],
  // ListarAuditoria: consulta da plataforma (spec 010, RF24).
  exports: [REGISTRADOR_AUDITORIA, ListarAuditoriaCasoDeUso],
})
export class AuditoriaModulo {}
