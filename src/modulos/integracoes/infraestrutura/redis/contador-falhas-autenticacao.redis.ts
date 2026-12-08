import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../../compartilhado/infraestrutura/redis/redis.modulo';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../../aplicacao/opcoes-integracoes';
import type { ContadorFalhasAutenticacaoPorta } from '../../aplicacao/portas/contador-falhas-autenticacao.porta';

/** Janela fixa de um minuto (RF10). */
export const JANELA_FALHAS_SEGUNDOS = 60;

const chave = (ip: string): string => `limite:apiPublicaFalhas:${ip}`;

/**
 * Autenticações recusadas por IP (RF10; Design técnico, Autenticação passo 5): `INCR` com
 * `EXPIRE NX` na falha; a consulta só lê o contador, antes de qualquer acesso ao banco.
 */
@Injectable()
export class ContadorFalhasAutenticacaoRedis implements ContadorFalhasAutenticacaoPorta {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
  ) {}

  async bloqueado(ip: string): Promise<number | null> {
    const valor = await this.redis.get(chave(ip));
    if (valor === null || Number(valor) < this.opcoes.falhasAutenticacaoPorMinuto) return null;
    const restante = await this.redis.ttl(chave(ip));
    return restante > 0 ? restante : JANELA_FALHAS_SEGUNDOS;
  }

  async registrarFalha(ip: string): Promise<void> {
    await this.redis.multi().incr(chave(ip)).expire(chave(ip), JANELA_FALHAS_SEGUNDOS, 'NX').exec();
  }
}
