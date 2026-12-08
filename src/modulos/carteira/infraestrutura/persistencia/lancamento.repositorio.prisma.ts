import { Injectable } from '@nestjs/common';
import {
  type Lancamento as LinhaLancamento,
  Prisma,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type {
  FiltroLancamentos,
  LancamentoRepositorio,
  PaginaLancamentos,
  SomaLancamentos,
} from '../../aplicacao/portas/lancamento.repositorio';
import { CarteiraErros } from '../../dominio/carteira.erros';
import type { Lancamento, TipoLancamento } from '../../dominio/lancamento.entidade';
import type { ReferenciaLancamento } from '../../dominio/referencia-lancamento';
import { lancamentoDaLinha, linhaDoLancamento } from './lancamento.mapeador';

function onde(filtro: FiltroLancamentos): Prisma.LancamentoWhereInput {
  return {
    organizacaoId: filtro.organizacaoId,
    ...(filtro.tipos.length === 0 ? {} : { tipo: { in: [...filtro.tipos] } }),
    ...(filtro.inicio === null && filtro.fim === null
      ? {}
      : {
          criadoEm: {
            ...(filtro.inicio === null ? {} : { gte: filtro.inicio }),
            ...(filtro.fim === null ? {} : { lt: filtro.fim }),
          },
        }),
  };
}

/** Mais novo primeiro: a sequência é a ordem real dentro da carteira (uma por organização). */
const ORDEM: Prisma.LancamentoOrderByWithRelationInput[] = [{ sequencia: 'desc' }];

/** Livro-caixa (RF01, RF02): só INSERT e SELECT; o gatilho do banco recusa UPDATE e DELETE. */
@Injectable()
export class LancamentoRepositorioPrisma implements LancamentoRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(lancamentos: readonly Lancamento[]): Promise<void> {
    try {
      await this.transacao.cliente.lancamento.createMany({
        data: lancamentos.map(linhaDoLancamento),
      });
    } catch (erro) {
      // Corrida rara entre carteiras diferentes com a mesma referência (RF04): a carteira
      // bloqueada protege a própria sequência, mas não a referência usada por outra organização.
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        throw CarteiraErros.referenciaEmUso();
      }
      throw erro;
    }
  }

  async daReferencia(referencia: ReferenciaLancamento): Promise<Lancamento[]> {
    const linhas = await this.transacao.cliente.lancamento.findMany({
      where: { referenciaTipo: referencia.tipo, referenciaId: referencia.id },
      orderBy: [{ sequencia: 'asc' }],
    });
    return linhas.map(lancamentoDaLinha);
  }

  async listar(
    filtro: FiltroLancamentos,
    pagina: number,
    tamanho: number,
  ): Promise<PaginaLancamentos> {
    const where = onde(filtro);
    const [linhas, total] = await Promise.all([
      this.transacao.cliente.lancamento.findMany({
        where,
        orderBy: ORDEM,
        skip: (pagina - 1) * tamanho,
        take: tamanho,
      }),
      this.transacao.cliente.lancamento.count({ where }),
    ]);
    return { itens: linhas.map(lancamentoDaLinha), total };
  }

  /** Agregação no banco com o índice `lancamentos_tipo_criado_idx` (spec 010, RNF02). */
  async somarPeriodo(inicio: Date, fim: Date): Promise<SomaLancamentos[]> {
    const linhas = await this.transacao.cliente.$queryRaw<
      { tipo: TipoLancamento; referencia_tipo: string; credito: boolean; total: bigint }[]
    >`
      SELECT tipo, referencia_tipo, (efeito_disponivel_centavos > 0) AS credito,
             sum(valor_centavos)::bigint AS total
      FROM lancamentos
      WHERE tipo IN ('CAPTURA', 'ESTORNO', 'AJUSTE')
        AND criado_em >= ${inicio} AND criado_em < ${fim}
      GROUP BY tipo, referencia_tipo, (efeito_disponivel_centavos > 0)`;
    return linhas.map((linha) => ({
      tipo: linha.tipo,
      referenciaTipo: linha.referencia_tipo,
      credito: linha.credito,
      total: Dinheiro.deCentavos(linha.total),
    }));
  }

  contar(filtro: FiltroLancamentos): Promise<number> {
    return this.transacao.cliente.lancamento.count({ where: onde(filtro) });
  }

  /** Paginação por cursor na sequência (RNF06): cada lote é uma consulta curta. */
  async *percorrerEmLotes(
    filtro: FiltroLancamentos,
    tamanhoLote: number,
  ): AsyncIterable<Lancamento[]> {
    const where = onde(filtro);
    let antesDe: bigint | null = null;
    for (;;) {
      const linhas: LinhaLancamento[] = await this.transacao.cliente.lancamento.findMany({
        where: antesDe === null ? where : { AND: [where, { sequencia: { lt: antesDe } }] },
        orderBy: ORDEM,
        take: tamanhoLote,
      });
      if (linhas.length === 0) return;
      yield linhas.map(lancamentoDaLinha);
      if (linhas.length < tamanhoLote) return;
      antesDe = linhas[linhas.length - 1]?.sequencia ?? null;
    }
  }
}
