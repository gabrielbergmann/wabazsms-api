import { Injectable } from '@nestjs/common';
import type {
  ChaveIdempotenciaExistente,
  ChaveIdempotenciaRepositorio,
  NovaChaveIdempotencia,
  ResultadoReserva,
} from '../../aplicacao/idempotencia/chave-idempotencia.repositorio';
import { PrismaServico } from '../prisma/prisma.servico';

const TENTATIVAS_RESERVA = 3;

/**
 * Repositório das chaves de idempotência. Fica fora da transação do caso de uso de propósito:
 * a reserva precisa valer na hora para outra requisição com a mesma chave enxergar.
 */
@Injectable()
export class ChaveIdempotenciaRepositorioPrisma implements ChaveIdempotenciaRepositorio {
  constructor(private readonly prisma: PrismaServico) {}

  async reservar(nova: NovaChaveIdempotencia, agora: Date): Promise<ResultadoReserva> {
    for (let tentativa = 0; tentativa < TENTATIVAS_RESERVA; tentativa++) {
      const reservadas = await this.prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO chaves_idempotencia
          (id, organizacao_id, chave, metodo, rota, hash_requisicao, estado,
           criado_em, travada_ate, expira_em)
        VALUES
          (${nova.id}::uuid, ${nova.organizacaoId}::uuid, ${nova.chave}::uuid, ${nova.metodo},
           ${nova.rota}, ${nova.hashRequisicao}, 'EM_PROCESSAMENTO',
           ${nova.criadoEm}, ${nova.travadaAte}, ${nova.expiraEm})
        ON CONFLICT (organizacao_id, chave) DO UPDATE SET
          id = EXCLUDED.id,
          metodo = EXCLUDED.metodo,
          rota = EXCLUDED.rota,
          hash_requisicao = EXCLUDED.hash_requisicao,
          estado = 'EM_PROCESSAMENTO',
          status_resposta = NULL,
          corpo_resposta = NULL,
          criado_em = EXCLUDED.criado_em,
          travada_ate = EXCLUDED.travada_ate,
          expira_em = EXCLUDED.expira_em
        WHERE chaves_idempotencia.expira_em <= ${agora}
           OR (chaves_idempotencia.estado = 'EM_PROCESSAMENTO'
               AND chaves_idempotencia.travada_ate <= ${agora}
               AND chaves_idempotencia.hash_requisicao = EXCLUDED.hash_requisicao)
        RETURNING id`;
      const reservada = reservadas[0];
      if (reservada !== undefined) {
        return { tipo: 'reservada', id: reservada.id };
      }

      const existente = await this.prisma.chaveIdempotencia.findUnique({
        where: { organizacaoId_chave: { organizacaoId: nova.organizacaoId, chave: nova.chave } },
      });
      if (existente !== null) {
        const registro: ChaveIdempotenciaExistente = {
          id: existente.id,
          hashRequisicao: existente.hashRequisicao,
          estado: existente.estado,
          statusResposta: existente.statusResposta,
          corpoResposta: existente.corpoResposta,
        };
        return { tipo: 'existente', registro };
      }
      // A chave foi liberada entre o INSERT e a leitura: tenta reservar de novo.
    }
    throw new Error('nao foi possivel reservar a chave de idempotencia');
  }

  async concluir(id: string, statusResposta: number, corpoResposta: unknown): Promise<void> {
    const corpo = corpoResposta === undefined ? null : JSON.stringify(corpoResposta);
    await this.prisma.$executeRaw`
      UPDATE chaves_idempotencia
         SET estado = 'CONCLUIDA', status_resposta = ${statusResposta},
             corpo_resposta = ${corpo}::jsonb
       WHERE id = ${id}::uuid`;
  }

  async remover(id: string): Promise<void> {
    await this.prisma.chaveIdempotencia.deleteMany({ where: { id } });
  }

  async removerVencidas(agora: Date): Promise<number> {
    const { count } = await this.prisma.chaveIdempotencia.deleteMany({
      where: { expiraEm: { lte: agora } },
    });
    return count;
  }
}
