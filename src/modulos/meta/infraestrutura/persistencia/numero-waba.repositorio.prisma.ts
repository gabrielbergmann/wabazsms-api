import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  DadosNumeroWaba,
  NumeroSincronizado,
  NumeroWabaRepositorio,
} from '../../aplicacao/portas/numero-waba.repositorio';
import type { NumeroWaba } from '../../dominio/conta-meta';

const ORDEM = [{ numeroExibicao: 'asc' as const }, { id: 'asc' as const }];

/** Números das WABAs (spec 007, `meta_numeros`), no cliente da transação corrente. */
@Injectable()
export class NumeroWabaRepositorioPrisma implements NumeroWabaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async listarDaWaba(wabaId: string): Promise<NumeroWaba[]> {
    return this.transacao.cliente.numeroWabaMeta.findMany({ where: { wabaId }, orderBy: ORDEM });
  }

  async listarDasWabas(wabaIds: readonly string[]): Promise<NumeroWaba[]> {
    if (wabaIds.length === 0) return [];
    return this.transacao.cliente.numeroWabaMeta.findMany({
      where: { wabaId: { in: [...wabaIds] } },
      orderBy: ORDEM,
    });
  }

  async substituirDaWaba(
    waba: { id: string; organizacaoId: string },
    numeros: readonly NumeroSincronizado[],
    gerarId: () => string,
  ): Promise<void> {
    const cliente = this.transacao.cliente;
    for (const numero of numeros) {
      await cliente.numeroWabaMeta.upsert({
        where: {
          organizacaoId_metaNumeroId: {
            organizacaoId: waba.organizacaoId,
            metaNumeroId: numero.metaNumeroId,
          },
        },
        create: { ...numero, id: gerarId(), organizacaoId: waba.organizacaoId, wabaId: waba.id },
        update: { ...numero, wabaId: waba.id },
      });
    }
    await cliente.numeroWabaMeta.deleteMany({
      where: {
        wabaId: waba.id,
        metaNumeroId: { notIn: numeros.map((numero) => numero.metaNumeroId) },
      },
    });
  }

  async atualizar(id: string, campos: Partial<DadosNumeroWaba>): Promise<void> {
    await this.transacao.cliente.numeroWabaMeta.update({ where: { id }, data: campos });
  }

  async contarDaBm(bmId: string): Promise<number> {
    return this.transacao.cliente.numeroWabaMeta.count({ where: { waba: { bmId } } });
  }
}
