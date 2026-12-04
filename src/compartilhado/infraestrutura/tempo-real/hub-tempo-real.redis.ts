import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { PinoLogger } from 'nestjs-pino';
import { Observable, type Subscriber } from 'rxjs';
import { z } from 'zod';
import { GERADOR_ID, type GeradorId } from '../../aplicacao/gerador-id.porta';
import type {
  AssinanteTempoReal,
  EventoTempoReal,
  PublicadorTempoReal,
} from '../../aplicacao/tempo-real.porta';
import { REDIS } from '../redis/redis.modulo';

const PREFIXO_CANAL = 'eventos:organizacao:';

const esquemaEvento = z.object({
  id: z.string().min(1),
  tipo: z.string().min(1),
  dados: z.looseObject({ id: z.string().min(1) }),
});

/**
 * Hub de eventos em tempo real por organização sobre Redis pub/sub (ADR-001.8 da spec 001).
 * Uma conexão assinante por processo; assina o canal da organização no primeiro assinante
 * local e cancela no último. A rota `GET /v1/eventos` (spec de organizações) usa `assinar`.
 */
@Injectable()
export class HubTempoRealRedis implements PublicadorTempoReal, AssinanteTempoReal, OnModuleDestroy {
  private assinanteRedis: Redis | undefined;
  private readonly assinantes = new Map<string, Set<Subscriber<EventoTempoReal>>>();

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(HubTempoRealRedis.name);
  }

  async publicar(organizacaoId: string, evento: Omit<EventoTempoReal, 'id'>): Promise<void> {
    const completo: EventoTempoReal = { id: this.geradorId.gerar(), ...evento };
    await this.redis.publish(PREFIXO_CANAL + organizacaoId, JSON.stringify(completo));
  }

  assinar(organizacaoId: string): Observable<EventoTempoReal> {
    return new Observable<EventoTempoReal>((assinante) => {
      let locais = this.assinantes.get(organizacaoId);
      if (locais === undefined) {
        locais = new Set();
        this.assinantes.set(organizacaoId, locais);
        this.conexaoAssinante()
          .subscribe(PREFIXO_CANAL + organizacaoId)
          .catch((erro: unknown) => {
            assinante.error(erro);
          });
      }
      locais.add(assinante);

      return () => {
        this.removerAssinante(organizacaoId, assinante);
      };
    });
  }

  async onModuleDestroy(): Promise<void> {
    for (const locais of this.assinantes.values()) {
      for (const assinante of locais) {
        assinante.complete();
      }
    }
    this.assinantes.clear();
    if (this.assinanteRedis !== undefined && this.assinanteRedis.status !== 'end') {
      await this.assinanteRedis.quit();
    }
  }

  private conexaoAssinante(): Redis {
    if (this.assinanteRedis === undefined) {
      const conexao = this.redis.duplicate({ maxRetriesPerRequest: null });
      conexao.on('message', (canal: string, mensagem: string) => {
        this.entregar(canal, mensagem);
      });
      this.assinanteRedis = conexao;
    }
    return this.assinanteRedis;
  }

  private entregar(canal: string, mensagem: string): void {
    const organizacaoId = canal.slice(PREFIXO_CANAL.length);
    const locais = this.assinantes.get(organizacaoId);
    if (locais === undefined) return;

    let conteudo: unknown;
    try {
      conteudo = JSON.parse(mensagem);
    } catch {
      this.logger.warn({ organizacaoId }, 'evento de tempo real com JSON invalido descartado');
      return;
    }
    const resultado = esquemaEvento.safeParse(conteudo);
    if (!resultado.success) {
      this.logger.warn({ organizacaoId }, 'evento de tempo real fora do formato descartado');
      return;
    }
    for (const assinante of locais) {
      assinante.next(resultado.data);
    }
  }

  private removerAssinante(organizacaoId: string, assinante: Subscriber<EventoTempoReal>): void {
    const locais = this.assinantes.get(organizacaoId);
    if (locais === undefined) return;
    locais.delete(assinante);
    if (locais.size === 0) {
      this.assinantes.delete(organizacaoId);
      this.assinanteRedis?.unsubscribe(PREFIXO_CANAL + organizacaoId).catch((erro: unknown) => {
        this.logger.warn({ err: erro, organizacaoId }, 'falha ao cancelar canal de tempo real');
      });
    }
  }
}
