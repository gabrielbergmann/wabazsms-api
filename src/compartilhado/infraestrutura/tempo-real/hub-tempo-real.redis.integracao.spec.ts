import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Redis } from 'ioredis';
import { PinoLogger } from 'nestjs-pino';
import { firstValueFrom, take, timeout, toArray } from 'rxjs';
import type { EventoTempoReal } from '../../aplicacao/tempo-real.porta';
import { GeradorIdUuidV7 } from '../identificadores/gerador-id-uuid-v7';
import { opcoesRedisDaUrl } from '../redis/opcoes-redis';
import { HubTempoRealRedis } from './hub-tempo-real.redis';

const ORGANIZACAO_A = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e0a';
const ORGANIZACAO_B = '0193a3f2-7c1e-7b55-9a1e-3f0c2d4b8e0b';

/** Duas instâncias da API, cada uma com a própria conexão Redis. */
describe('HubTempoRealRedis (integracao)', () => {
  const logger = new PinoLogger({ pinoHttp: { level: 'silent' } });
  let conexoes: Redis[];
  let instanciaA: HubTempoRealRedis;
  let instanciaB: HubTempoRealRedis;

  beforeAll(() => {
    const url = process.env['REDIS_URL'] ?? '';
    conexoes = [new Redis(opcoesRedisDaUrl(url)), new Redis(opcoesRedisDaUrl(url))];
    const [redisA, redisB] = conexoes;
    if (redisA === undefined || redisB === undefined) throw new Error('conexoes ausentes');
    instanciaA = new HubTempoRealRedis(redisA, new GeradorIdUuidV7(), logger);
    instanciaB = new HubTempoRealRedis(redisB, new GeradorIdUuidV7(), logger);
  });

  afterAll(async () => {
    await Promise.all([instanciaA.onModuleDestroy(), instanciaB.onModuleDestroy()]);
    await Promise.all(conexoes.map((conexao) => conexao.quit()));
  });

  const esperarInscricao = () => new Promise((resolver) => setTimeout(resolver, 200));

  it('entrega o evento a assinantes da organizacao em outra instancia, e so a ela', async () => {
    const daOrganizacaoA = firstValueFrom(
      instanciaB.assinar(ORGANIZACAO_A).pipe(take(2), toArray(), timeout(5000)),
    );
    const outroAssinanteA = firstValueFrom(
      instanciaB.assinar(ORGANIZACAO_A).pipe(take(1), timeout(5000)),
    );
    const recebidosB: EventoTempoReal[] = [];
    const inscricaoB = instanciaB.assinar(ORGANIZACAO_B).subscribe((evento) => {
      recebidosB.push(evento);
    });
    await esperarInscricao();

    await instanciaA.publicar(ORGANIZACAO_A, { tipo: 'pedido.atualizado', dados: { id: 'p1' } });
    await instanciaA.publicar(ORGANIZACAO_A, { tipo: 'carteira.atualizada', dados: { id: 'c1' } });

    const eventos = await daOrganizacaoA;
    expect(eventos.map((evento) => evento.tipo)).toEqual([
      'pedido.atualizado',
      'carteira.atualizada',
    ]);
    expect(eventos[0]?.dados).toEqual({ id: 'p1' });
    expect(eventos[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
    await expect(outroAssinanteA).resolves.toMatchObject({ tipo: 'pedido.atualizado' });
    expect(recebidosB).toEqual([]);
    inscricaoB.unsubscribe();
  });

  it('descarta mensagem fora do formato sem derrubar o assinante', async () => {
    const proximo = firstValueFrom(instanciaB.assinar(ORGANIZACAO_A).pipe(take(1), timeout(5000)));
    await esperarInscricao();
    const [redisA] = conexoes;
    await redisA?.publish(`eventos:organizacao:${ORGANIZACAO_A}`, 'nao-e-json');
    await redisA?.publish(`eventos:organizacao:${ORGANIZACAO_A}`, JSON.stringify({ tipo: 'x' }));
    await instanciaA.publicar(ORGANIZACAO_A, { tipo: 'notificacao.criada', dados: { id: 'n1' } });
    await expect(proximo).resolves.toMatchObject({ tipo: 'notificacao.criada' });
  });
});
