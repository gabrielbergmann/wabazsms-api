import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { BmMetaRepositorio } from '../../aplicacao/portas/bm-meta.repositorio';
import type { BmMeta } from '../../dominio/conta-meta';

/** BMs conectadas (spec 007, `meta_bms`), no cliente da transação corrente. */
@Injectable()
export class BmMetaRepositorioPrisma implements BmMetaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async buscarPorId(id: string): Promise<BmMeta | null> {
    return this.transacao.cliente.bmMeta.findUnique({ where: { id } });
  }

  async buscarDaOrganizacao(organizacaoId: string, id: string): Promise<BmMeta | null> {
    return this.transacao.cliente.bmMeta.findFirst({ where: { id, organizacaoId } });
  }

  async buscarPorMetaId(organizacaoId: string, metaBmId: string): Promise<BmMeta | null> {
    return this.transacao.cliente.bmMeta.findUnique({
      where: { organizacaoId_metaBmId: { organizacaoId, metaBmId } },
    });
  }

  async listarDaOrganizacao(organizacaoId: string): Promise<BmMeta[]> {
    return this.transacao.cliente.bmMeta.findMany({
      where: { organizacaoId },
      orderBy: [{ conectadaEm: 'desc' }, { id: 'desc' }],
    });
  }

  async listarConectadas(): Promise<string[]> {
    const linhas = await this.transacao.cliente.bmMeta.findMany({
      where: { status: 'CONECTADA' },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return linhas.map((linha) => linha.id);
  }

  async salvar(bm: BmMeta): Promise<void> {
    const { id, ...dados } = bm;
    await this.transacao.cliente.bmMeta.upsert({
      where: { id },
      create: bm,
      update: dados,
    });
  }

  async atualizar(
    id: string,
    campos: Partial<Omit<BmMeta, 'id' | 'organizacaoId'>>,
  ): Promise<void> {
    await this.transacao.cliente.bmMeta.update({ where: { id }, data: campos });
  }

  async apagar(id: string): Promise<void> {
    await this.transacao.cliente.bmMeta.delete({ where: { id } });
  }

  async marcarExigeReautorizacao(id: string, motivo: string, agora: Date): Promise<boolean> {
    // Condicional no próprio UPDATE: dois processos concorrentes não notificam duas vezes.
    const { count } = await this.transacao.cliente.bmMeta.updateMany({
      where: { id, status: 'CONECTADA' },
      data: { status: 'EXIGE_REAUTORIZACAO', motivoReautorizacao: motivo, atualizadoEm: agora },
    });
    return count === 1;
  }
}
