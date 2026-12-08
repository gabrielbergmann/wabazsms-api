import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { WabaMetaRepositorio } from '../../aplicacao/portas/waba-meta.repositorio';
import type { WabaMeta } from '../../dominio/conta-meta';

const ORDEM = [{ criadoEm: 'asc' as const }, { id: 'asc' as const }];

/** WABAs das BMs (spec 007, `meta_wabas`), no cliente da transação corrente. */
@Injectable()
export class WabaMetaRepositorioPrisma implements WabaMetaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async buscarPorId(id: string): Promise<WabaMeta | null> {
    return this.transacao.cliente.wabaMeta.findUnique({ where: { id } });
  }

  async buscarDaOrganizacao(organizacaoId: string, id: string): Promise<WabaMeta | null> {
    return this.transacao.cliente.wabaMeta.findFirst({ where: { id, organizacaoId } });
  }

  async buscarPorMetaId(organizacaoId: string, metaWabaId: string): Promise<WabaMeta | null> {
    return this.transacao.cliente.wabaMeta.findUnique({
      where: { organizacaoId_metaWabaId: { organizacaoId, metaWabaId } },
    });
  }

  async listarDaBm(bmId: string): Promise<WabaMeta[]> {
    return this.transacao.cliente.wabaMeta.findMany({ where: { bmId }, orderBy: ORDEM });
  }

  async listarDaOrganizacao(organizacaoId: string): Promise<WabaMeta[]> {
    return this.transacao.cliente.wabaMeta.findMany({ where: { organizacaoId }, orderBy: ORDEM });
  }

  async listarPorMetaId(metaWabaId: string): Promise<WabaMeta[]> {
    return this.transacao.cliente.wabaMeta.findMany({ where: { metaWabaId }, orderBy: ORDEM });
  }

  async salvar(waba: WabaMeta): Promise<void> {
    const { id, ...dados } = waba;
    await this.transacao.cliente.wabaMeta.upsert({ where: { id }, create: waba, update: dados });
  }

  async atualizar(
    id: string,
    campos: Partial<Omit<WabaMeta, 'id' | 'organizacaoId'>>,
  ): Promise<void> {
    await this.transacao.cliente.wabaMeta.update({ where: { id }, data: campos });
  }
}
