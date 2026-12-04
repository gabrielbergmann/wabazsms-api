import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  AcessoMembro,
  FiltroMembros,
  MembroRepositorio,
  VinculoAtivo,
} from '../aplicacao/portas/membro.repositorio';
import { Membro, type PerfilMembro } from '../dominio/membro.entidade';

@Injectable()
export class MembroRepositorioPrisma implements MembroRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(membro: Membro): Promise<void> {
    await this.transacao.cliente.membro.create({ data: { ...membro.paraProps() } });
  }

  async listarAtivosDoUsuario(usuarioId: string): Promise<VinculoAtivo[]> {
    const linhas = await this.transacao.cliente.membro.findMany({
      where: { usuarioId, status: 'ATIVO' },
      include: { organizacao: { select: { nome: true, status: true } } },
      orderBy: [
        { ultimoAcessoEm: { sort: 'desc', nulls: 'last' } },
        { criadoEm: 'asc' },
        { id: 'asc' },
      ],
    });
    return linhas.map((linha) => ({
      organizacaoId: linha.organizacaoId,
      nome: linha.organizacao.nome,
      perfil: linha.perfil,
      status: linha.organizacao.status,
    }));
  }

  async buscarPorId(organizacaoId: string, id: string): Promise<Membro | null> {
    const linha = await this.transacao.cliente.membro.findFirst({ where: { id, organizacaoId } });
    return linha === null ? null : Membro.reconstituir(linha);
  }

  async buscarDoUsuario(organizacaoId: string, usuarioId: string): Promise<Membro | null> {
    const linha = await this.transacao.cliente.membro.findUnique({
      where: { organizacaoId_usuarioId: { organizacaoId, usuarioId } },
    });
    return linha === null ? null : Membro.reconstituir(linha);
  }

  /** Uma consulta pelo índice único `(organizacao_id, usuario_id)` com join na organização. */
  async buscarAcesso(organizacaoId: string, usuarioId: string): Promise<AcessoMembro | null> {
    const linha = await this.transacao.cliente.membro.findUnique({
      where: { organizacaoId_usuarioId: { organizacaoId, usuarioId } },
      select: { perfil: true, status: true, organizacao: { select: { status: true } } },
    });
    return linha === null
      ? null
      : {
          perfil: linha.perfil,
          statusMembro: linha.status,
          statusOrganizacao: linha.organizacao.status,
        };
  }

  async listar(filtro: FiltroMembros): Promise<{ itens: Membro[]; total: number }> {
    const where: Prisma.MembroWhereInput = {
      organizacaoId: filtro.organizacaoId,
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
      ...(filtro.perfil === undefined ? {} : { perfil: filtro.perfil }),
    };
    const cliente = this.transacao.cliente;
    const [linhas, total] = await Promise.all([
      cliente.membro.findMany({
        where,
        orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      cliente.membro.count({ where }),
    ]);
    return { itens: linhas.map((linha) => Membro.reconstituir(linha)), total };
  }

  async listarAtivosComPerfis(
    organizacaoId: string,
    perfis: readonly PerfilMembro[],
  ): Promise<Membro[]> {
    const linhas = await this.transacao.cliente.membro.findMany({
      where: { organizacaoId, status: 'ATIVO', perfil: { in: [...perfis] } },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map((linha) => Membro.reconstituir(linha));
  }

  async salvar(membro: Membro): Promise<void> {
    const { id, ...dados } = membro.paraProps();
    await this.transacao.cliente.membro.update({ where: { id }, data: dados });
  }

  async remover(membro: Membro): Promise<void> {
    await this.transacao.cliente.membro.delete({ where: { id: membro.id } });
  }
}
