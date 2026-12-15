import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import type { SessaoRepositorio } from '../../aplicacao/portas/sessao.repositorio';
import { Sessao } from '../../dominio/sessao.entidade';

const chaveSessao = (hash: string): string => `sessao:${hash}`;
const chaveIndice = (usuarioId: string): string => `usuario:${usuarioId}:sessoes`;

/** Valor guardado no Redis (validado na leitura). O hash é a própria chave. */
const sessaoGuardadaEsquema = z.object({
  id: z.string(),
  // Sessão gravada antes da spec 012 não tem tipo nem extensão: é do app (RF09).
  tipo: z.enum(['APP', 'EXTENSAO']).default('APP'),
  extensaoId: z.string().nullable().default(null),
  usuarioId: z.string(),
  organizacaoAtivaId: z.string().nullable(),
  segundoFatorVerificado: z.boolean(),
  criadaEm: z.iso.datetime(),
  ultimoUsoEm: z.iso.datetime(),
  expiraEm: z.iso.datetime(),
  ip: z.string(),
  agenteUsuario: z.string(),
});

function serializar(sessao: Sessao): string {
  const props = sessao.paraProps();
  return JSON.stringify({
    id: props.id,
    tipo: props.tipo,
    extensaoId: props.extensaoId,
    usuarioId: props.usuarioId,
    organizacaoAtivaId: props.organizacaoAtivaId,
    segundoFatorVerificado: props.segundoFatorVerificado,
    criadaEm: props.criadaEm.toISOString(),
    ultimoUsoEm: props.ultimoUsoEm.toISOString(),
    expiraEm: props.expiraEm.toISOString(),
    ip: props.ip,
    agenteUsuario: props.agenteUsuario,
  });
}

function desserializar(hash: string, valor: string | null): Sessao | null {
  if (valor === null) return null;
  const lido = sessaoGuardadaEsquema.safeParse(JSON.parse(valor));
  if (!lido.success) return null;
  // Valor incoerente nunca vira sessão do app, que pode mais que a da extensão.
  if ((lido.data.tipo === 'EXTENSAO') !== (lido.data.extensaoId !== null)) return null;
  return Sessao.reconstituir({
    ...lido.data,
    hashToken: hash,
    criadaEm: new Date(lido.data.criadaEm),
    ultimoUsoEm: new Date(lido.data.ultimoUsoEm),
    expiraEm: new Date(lido.data.expiraEm),
  });
}

/** Sessões no Redis (ADR-001 da spec 002): `sessao:<hash>` e o SET `usuario:<id>:sessoes`. */
@Injectable()
export class SessaoRepositorioRedis implements SessaoRepositorio {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async salvar(sessao: Sessao, segundosDeVida: number): Promise<void> {
    const indice = chaveIndice(sessao.usuarioId);
    const ateFim = Math.max(1, Math.ceil((sessao.expiraEm.getTime() - Date.now()) / 1000));
    await this.redis
      .multi()
      .set(chaveSessao(sessao.hashToken), serializar(sessao), 'EX', segundosDeVida)
      .sadd(indice, sessao.hashToken)
      // O índice vive tanto quanto a sessão mais longa do usuário.
      .expire(indice, ateFim, 'NX')
      .expire(indice, ateFim, 'GT')
      .exec();
  }

  async buscarPorHash(hashToken: string): Promise<Sessao | null> {
    return desserializar(hashToken, await this.redis.get(chaveSessao(hashToken)));
  }

  async listarDoUsuario(usuarioId: string): Promise<Sessao[]> {
    const indice = chaveIndice(usuarioId);
    const hashes = await this.redis.smembers(indice);
    if (hashes.length === 0) return [];
    const valores = await this.redis.mget(hashes.map(chaveSessao));
    const sessoes: Sessao[] = [];
    const vencidas: string[] = [];
    hashes.forEach((hash, posicao) => {
      const sessao = desserializar(hash, valores[posicao] ?? null);
      if (sessao === null) vencidas.push(hash);
      else sessoes.push(sessao);
    });
    if (vencidas.length > 0) await this.redis.srem(indice, ...vencidas);
    return sessoes;
  }

  async remover(sessao: Pick<Sessao, 'hashToken' | 'usuarioId'>): Promise<void> {
    await this.redis
      .multi()
      .del(chaveSessao(sessao.hashToken))
      .srem(chaveIndice(sessao.usuarioId), sessao.hashToken)
      .exec();
  }

  async removerTodasDoUsuario(usuarioId: string): Promise<number> {
    const indice = chaveIndice(usuarioId);
    const hashes = await this.redis.smembers(indice);
    if (hashes.length === 0) return 0;
    const removidas = await this.redis.del(...hashes.map(chaveSessao));
    await this.redis.del(indice);
    return removidas;
  }
}
