import { Injectable } from '@nestjs/common';
import type {
  AtivacaoWaba as LinhaAtivacao,
  Prisma,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  AtivacaoWabaRepositorio,
  FiltroAtivacoes,
} from '../../aplicacao/portas/ativacao-waba.repositorio';
import { AtivacaoWaba } from '../../dominio/ativacao-waba.entidade';

function ativacaoDaLinha(linha: LinhaAtivacao): AtivacaoWaba {
  return AtivacaoWaba.reconstituir({ ...linha });
}

/**
 * Ativações do número na WABA (spec 007, `ativacoes_waba`), no cliente da transação corrente.
 * Bloqueio em `$queryRaw` (o TypedSQL precisa de banco para gerar, ADR-003.12 da spec 001).
 */
@Injectable()
export class AtivacaoWabaRepositorioPrisma implements AtivacaoWabaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async criar(ativacao: AtivacaoWaba): Promise<void> {
    await this.transacao.cliente.ativacaoWaba.create({ data: ativacao.paraProps() });
  }

  async salvar(ativacao: AtivacaoWaba): Promise<void> {
    const { id, ...dados } = ativacao.paraProps();
    await this.transacao.cliente.ativacaoWaba.update({ where: { id }, data: dados });
  }

  async bloquearPorId(id: string): Promise<AtivacaoWaba | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM ativacoes_waba WHERE id = ${id}::uuid FOR UPDATE`;
    const linha = await this.transacao.cliente.ativacaoWaba.findUnique({ where: { id } });
    return linha === null ? null : ativacaoDaLinha(linha);
  }

  async buscarDaOrganizacao(organizacaoId: string, id: string): Promise<AtivacaoWaba | null> {
    const linha = await this.transacao.cliente.ativacaoWaba.findFirst({
      where: { id, organizacaoId },
    });
    return linha === null ? null : ativacaoDaLinha(linha);
  }

  async buscarPorPedido(pedidoId: string): Promise<AtivacaoWaba | null> {
    const linha = await this.transacao.cliente.ativacaoWaba.findUnique({ where: { pedidoId } });
    return linha === null ? null : ativacaoDaLinha(linha);
  }

  async listar(filtro: FiltroAtivacoes): Promise<{ itens: AtivacaoWaba[]; total: number }> {
    const where: Prisma.AtivacaoWabaWhereInput = {
      organizacaoId: filtro.organizacaoId,
      ...(filtro.pedidoId === undefined ? {} : { pedidoId: filtro.pedidoId }),
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
    };
    const cliente = this.transacao.cliente;
    const [linhas, total] = await Promise.all([
      cliente.ativacaoWaba.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      cliente.ativacaoWaba.count({ where }),
    ]);
    return { itens: linhas.map(ativacaoDaLinha), total };
  }

  async listarParadas(antesDe: Date, limite: number): Promise<string[]> {
    const linhas = await this.transacao.cliente.ativacaoWaba.findMany({
      where: { status: 'EM_ANDAMENTO', atualizadoEm: { lt: antesDe } },
      select: { id: true },
      orderBy: { atualizadoEm: 'asc' },
      take: limite,
    });
    return linhas.map((linha) => linha.id);
  }

  async contarEmAndamentoForaDosNumerosNaBm(bmId: string): Promise<number> {
    const [linha] = await this.transacao.cliente.$queryRaw<{ total: bigint }[]>`
      SELECT count(*) AS total
      FROM ativacoes_waba a
      JOIN meta_wabas w ON w.id = a.waba_id
      WHERE w.bm_id = ${bmId}::uuid
        AND a.status = 'EM_ANDAMENTO'
        AND (a.meta_numero_id IS NULL OR NOT EXISTS (
          SELECT 1 FROM meta_numeros n
          JOIN meta_wabas nw ON nw.id = n.waba_id
          WHERE nw.bm_id = w.bm_id AND n.meta_numero_id = a.meta_numero_id
        ))`;
    return Number(linha?.total ?? 0n);
  }

  async contarEmAndamentoNaBm(bmId: string): Promise<number> {
    return this.transacao.cliente.ativacaoWaba.count({
      where: { status: 'EM_ANDAMENTO', waba: { bmId } },
    });
  }
}
