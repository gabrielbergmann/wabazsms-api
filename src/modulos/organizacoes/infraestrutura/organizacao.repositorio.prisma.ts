import { Injectable } from '@nestjs/common';
import { TransacaoPrisma } from '../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { OrganizacaoRepositorio } from '../aplicacao/portas/organizacao.repositorio';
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

  async bloquear(id: string): Promise<Organizacao | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM organizacoes WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async salvar(organizacao: Organizacao): Promise<void> {
    const { id, ...dados } = organizacao.paraProps();
    await this.transacao.cliente.organizacao.update({ where: { id }, data: dados });
  }
}
