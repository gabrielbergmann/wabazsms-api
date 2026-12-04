import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  EscopoNotificacoes,
  FiltroNotificacoes,
  NotificacaoRepositorio,
  PaginaNotificacoesRepositorio,
} from '../aplicacao/portas/notificacao.repositorio';
import { Notificacao } from '../dominio/notificacao.entidade';

/** Do usuário, na organização ativa ou da plataforma (`organizacao_id` nulo). */
const ondeEscopo = (escopo: EscopoNotificacoes): Prisma.NotificacaoWhereInput => ({
  usuarioId: escopo.usuarioId,
  OR:
    escopo.organizacaoId === null
      ? [{ organizacaoId: null }]
      : [{ organizacaoId: escopo.organizacaoId }, { organizacaoId: null }],
});

@Injectable()
export class NotificacaoRepositorioPrisma implements NotificacaoRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  /** `INSERT ... ON CONFLICT DO NOTHING` (`skipDuplicates`): devolve só as linhas novas. */
  async inserirNovas(notificacoes: readonly Notificacao[]): Promise<Notificacao[]> {
    const linhas = await this.transacao.cliente.notificacao.createManyAndReturn({
      data: notificacoes.map((notificacao) => ({ ...notificacao.paraProps() })),
      skipDuplicates: true,
    });
    return linhas.map((linha) => Notificacao.reconstituir(linha));
  }

  async listar(filtro: FiltroNotificacoes): Promise<PaginaNotificacoesRepositorio> {
    const escopo = ondeEscopo(filtro);
    const where: Prisma.NotificacaoWhereInput = filtro.apenasNaoLidas
      ? { AND: [escopo, { lidaEm: null }] }
      : escopo;
    const cliente = this.transacao.cliente;
    const [linhas, total, totalNaoLidas] = await Promise.all([
      cliente.notificacao.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      cliente.notificacao.count({ where }),
      cliente.notificacao.count({ where: { AND: [escopo, { lidaEm: null }] } }),
    ]);
    return {
      itens: linhas.map((linha) => Notificacao.reconstituir(linha)),
      total,
      totalNaoLidas,
    };
  }

  async marcarLida(usuarioId: string, id: string, agora: Date): Promise<boolean> {
    const cliente = this.transacao.cliente;
    const { count } = await cliente.notificacao.updateMany({
      where: { id, usuarioId, lidaEm: null },
      data: { lidaEm: agora },
    });
    if (count > 0) return true;
    return (await cliente.notificacao.count({ where: { id, usuarioId } })) > 0;
  }

  async marcarTodasLidas(escopo: EscopoNotificacoes, agora: Date): Promise<number> {
    const { count } = await this.transacao.cliente.notificacao.updateMany({
      where: { AND: [ondeEscopo(escopo), { lidaEm: null }] },
      data: { lidaEm: agora },
    });
    return count;
  }

  apagarAntigas(limite: Date, lote: number): Promise<number> {
    return this.transacao.cliente.$executeRaw`
      DELETE FROM notificacoes
      WHERE id IN (
        SELECT id FROM notificacoes WHERE criado_em < ${limite} ORDER BY criado_em LIMIT ${lote}
      )`;
  }
}
