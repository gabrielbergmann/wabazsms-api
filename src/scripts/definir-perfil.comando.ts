import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { z } from 'zod';
import { AppModulo } from '../app.modulo';
import { ErroDominio } from '../compartilhado/dominio/erro-dominio';
import { DefinirPerfilPlataformaCasoDeUso } from '../modulos/identidade/aplicacao/casos-de-uso/definir-perfil-plataforma.caso-de-uso';

const USO = 'Uso: pnpm admin:definir-perfil -- --email <email> --perfil SUPER_ADMIN|SUPORTE|NENHUM';

const argumentosEsquema = z.strictObject({
  email: z.email(),
  perfil: z.enum(['SUPER_ADMIN', 'SUPORTE', 'NENHUM']),
});

type Argumentos = z.infer<typeof argumentosEsquema>;

/** Escreve as mensagens de erro do comando (stderr no terminal; memória no teste). */
export type SaidaErro = (texto: string) => void;

function lerArgumentos(argumentos: readonly string[]): Argumentos | null {
  // `strict: false` não lança: opção desconhecida ou sem valor é recusada pelo `strictObject`.
  const { values } = parseArgs({
    args: argumentos.filter((argumento) => argumento !== '--'),
    options: { email: { type: 'string' }, perfil: { type: 'string' } },
    strict: false,
  });
  const lido = argumentosEsquema.safeParse(values);
  return lido.success ? lido.data : null;
}

function mensagemDe(erro: unknown): string {
  if (erro instanceof ErroDominio) return erro.mensagemUsuario;
  return erro instanceof Error ? erro.message : 'erro desconhecido';
}

/**
 * `pnpm admin:definir-perfil` (RF38, RF39; ADR-010 da spec 002): define o perfil de plataforma
 * de um usuário já cadastrado, registra auditoria e encerra as sessões dele. Devolve o código
 * de saída do processo (0 deu certo; 1 argumento inválido, usuário inexistente ou falha).
 */
export async function definirPerfilPorComando(
  argumentos: readonly string[],
  saidaErro: SaidaErro,
): Promise<number> {
  const lido = lerArgumentos(argumentos);
  if (lido === null) {
    saidaErro(`Falha ao definir o perfil: argumentos invalidos. ${USO}\n`);
    return 1;
  }

  const app = await NestFactory.createApplicationContext(AppModulo, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);
  try {
    const perfil = lido.perfil === 'NENHUM' ? null : lido.perfil;
    const { usuarioId } = await app
      .get(DefinirPerfilPlataformaCasoDeUso)
      .executar({ email: lido.email, perfil });
    logger.log(
      `perfil de plataforma definido: ${lido.perfil} (usuario ${usuarioId})`,
      'DefinirPerfil',
    );
    return 0;
  } catch (erro) {
    saidaErro(`Falha ao definir o perfil: ${mensagemDe(erro)}\n`);
    return 1;
  } finally {
    await app.close();
  }
}
