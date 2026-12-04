import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type {
  LimitadorRequisicoes,
  ResultadoLimite,
} from '../../aplicacao/limitador-requisicoes.porta';
import { RELOGIO, type Relogio } from '../../aplicacao/relogio.porta';
import { REDIS } from '../redis/redis.modulo';

/**
 * Janela fixa no Redis (ADR-001.9 da spec 001): `INCR` + `EXPIRE NX` numa transação MULTI.
 * Chave `limite:<chave>:<inicio da janela>`.
 */
@Injectable()
export class LimitadorRequisicoesRedis implements LimitadorRequisicoes {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async consumir(chave: string, limite: number, janelaSegundos: number): Promise<ResultadoLimite> {
    const agoraSegundos = Math.floor(this.relogio.agora().getTime() / 1000);
    const inicioJanela = agoraSegundos - (agoraSegundos % janelaSegundos);
    const reiniciaEmSegundos = inicioJanela + janelaSegundos - agoraSegundos;
    const chaveRedis = `limite:${chave}:${inicioJanela}`;

    const resultados = await this.redis
      .multi()
      .incr(chaveRedis)
      .expire(chaveRedis, janelaSegundos, 'NX')
      .exec();
    const [erro, contagem] = resultados?.[0] ?? [new Error('transacao do limite abortada'), 0];
    if (erro !== null) throw erro;

    return {
      permitido: Number(contagem) <= limite,
      restante: Math.max(0, limite - Number(contagem)),
      reiniciaEmSegundos,
    };
  }
}
