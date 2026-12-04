import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validarAmbiente } from './ambiente.esquema';

/**
 * Configuração validada com Zod na subida (RF05, RF06). Leia com
 * `ConfigService<Ambiente, true>` e `get('NOME', { infer: true })`.
 */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validarAmbiente })],
})
export class ConfigModulo {}
