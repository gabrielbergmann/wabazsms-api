import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { ConviteRepositorio, FiltroConvites } from '../aplicacao/portas/convite.repositorio';
import { Convite } from '../dominio/convite.entidade';

/** Filtro da situação calculada (`EXPIRADO` = `PENDENTE` com `expira_em` vencido). */
function ondeSituacao(filtro: FiltroConvites): Prisma.ConviteWhereInput {
  switch (filtro.situacao) {
    case undefined:
      return {};
    case 'PENDENTE':
      return { status: 'PENDENTE', expiraEm: { gt: filtro.agora } };
    case 'EXPIRADO':
      return { status: 'PENDENTE', expiraEm: { lte: filtro.agora } };
    default:
      return { status: filtro.situacao };
  }
}

@Injectable()
export class ConviteRepositorioPrisma implements ConviteRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(convite: Convite): Promise<void> {
    await this.transacao.cliente.convite.create({ data: { ...convite.paraProps() } });
  }

  async salvar(convite: Convite): Promise<void> {
    const { id, ...dados } = convite.paraProps();
    await this.transacao.cliente.convite.update({ where: { id }, data: dados });
  }

  async buscarPorId(organizacaoId: string, id: string): Promise<Convite | null> {
    const linha = await this.transacao.cliente.convite.findFirst({ where: { id, organizacaoId } });
    return linha === null ? null : Convite.reconstituir(linha);
  }

  async buscarPorTokenHash(tokenHash: string, bloquear = false): Promise<Convite | null> {
    const cliente = this.transacao.cliente;
    if (bloquear) {
      await cliente.$queryRaw`SELECT id FROM convites WHERE token_hash = ${tokenHash} FOR UPDATE`;
    }
    const linha = await cliente.convite.findUnique({ where: { tokenHash } });
    return linha === null ? null : Convite.reconstituir(linha);
  }

  async listarPendentesDoEmail(organizacaoId: string, email: string): Promise<Convite[]> {
    const linhas = await this.transacao.cliente.convite.findMany({
      where: { organizacaoId, email, status: 'PENDENTE' },
    });
    return linhas.map((linha) => Convite.reconstituir(linha));
  }

  contarPendentesVigentes(organizacaoId: string, agora: Date): Promise<number> {
    return this.transacao.cliente.convite.count({
      where: { organizacaoId, status: 'PENDENTE', expiraEm: { gt: agora } },
    });
  }

  async listar(filtro: FiltroConvites): Promise<{ itens: Convite[]; total: number }> {
    const where: Prisma.ConviteWhereInput = {
      organizacaoId: filtro.organizacaoId,
      ...ondeSituacao(filtro),
    };
    const cliente = this.transacao.cliente;
    const [linhas, total] = await Promise.all([
      cliente.convite.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      cliente.convite.count({ where }),
    ]);
    return { itens: linhas.map((linha) => Convite.reconstituir(linha)), total };
  }
}
