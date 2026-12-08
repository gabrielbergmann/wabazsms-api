import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  FiltroOrganizacoesPlataforma,
  OrganizacaoRepositorio,
} from '../aplicacao/portas/organizacao.repositorio';
import { Organizacao } from '../dominio/organizacao.entidade';

@Injectable()
export class OrganizacaoRepositorioPrisma implements OrganizacaoRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(organizacao: Organizacao): Promise<void> {
    await this.transacao.cliente.organizacao.create({ data: { ...organizacao.paraProps() } });
  }

  async buscarPorId(id: string): Promise<Organizacao | null> {
    const linha = await this.transacao.cliente.organizacao.findUnique({ where: { id } });
    return linha === null ? null : Organizacao.reconstituir(linha);
  }

  async buscarPorIds(ids: readonly string[]): Promise<Organizacao[]> {
    if (ids.length === 0) return [];
    const linhas = await this.transacao.cliente.organizacao.findMany({
      where: { id: { in: [...ids] } },
    });
    return linhas.map((linha) => Organizacao.reconstituir(linha));
  }

  async bloquear(id: string): Promise<Organizacao | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM organizacoes WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async salvar(organizacao: Organizacao): Promise<void> {
    const { id, ...dados } = organizacao.paraProps();
    await this.transacao.cliente.organizacao.update({ where: { id }, data: dados });
  }

  async listarPlataforma(
    filtro: FiltroOrganizacoesPlataforma,
  ): Promise<{ itens: Organizacao[]; total: number }> {
    const termo = filtro.busca?.trim() ?? '';
    const digitos = termo.replace(/\D/g, '');
    const busca: Prisma.OrganizacaoWhereInput[] = [
      { nome: { contains: termo, mode: 'insensitive' } },
      { emailContato: { contains: termo.toLowerCase() } },
      ...(digitos === '' ? [] : [{ documentoNumero: digitos }]),
    ];
    const where: Prisma.OrganizacaoWhereInput = {
      ...(termo === '' ? {} : { OR: busca }),
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
    };
    const [linhas, total] = await Promise.all([
      this.transacao.cliente.organizacao.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      this.transacao.cliente.organizacao.count({ where }),
    ]);
    return { itens: linhas.map((linha) => Organizacao.reconstituir(linha)), total };
  }
}
