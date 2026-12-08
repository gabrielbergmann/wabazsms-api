import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type Usuario as LinhaUsuario,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  FiltroUsuariosPlataforma,
  UsuarioRepositorio,
} from '../../aplicacao/portas/usuario.repositorio';
import { Documento } from '../../../../compartilhado/dominio/documento.valor';
import { IdentidadeErros } from '../../dominio/identidade.erros';
import { type PerfilPlataforma, Usuario } from '../../dominio/usuario.entidade';

function paraEntidade(linha: LinhaUsuario): Usuario {
  return Usuario.reconstituir({
    id: linha.id,
    nome: linha.nome,
    email: linha.email,
    senhaHash: linha.senhaHash,
    documento:
      linha.documentoTipo === null || linha.documentoNumero === null
        ? null
        : Documento.reconstituir(linha.documentoTipo, linha.documentoNumero),
    emailConfirmadoEm: linha.emailConfirmadoEm,
    status: linha.status,
    perfilPlataforma: linha.perfilPlataforma,
    criadoEm: linha.criadoEm,
    atualizadoEm: linha.atualizadoEm,
    ultimoLoginEm: linha.ultimoLoginEm,
    bloqueadoEm: linha.bloqueadoEm,
    bloqueioMotivo: linha.bloqueioMotivo,
  });
}

function paraLinha(usuario: Usuario): LinhaUsuario {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    senhaHash: usuario.senhaHash,
    documentoTipo: usuario.documento?.tipo ?? null,
    documentoNumero: usuario.documento?.numero ?? null,
    emailConfirmadoEm: usuario.emailConfirmadoEm,
    status: usuario.status,
    perfilPlataforma: usuario.perfilPlataforma,
    ultimoLoginEm: usuario.ultimoLoginEm,
    bloqueadoEm: usuario.bloqueadoEm,
    bloqueioMotivo: usuario.bloqueioMotivo,
    criadoEm: usuario.criadoEm,
    atualizadoEm: usuario.atualizadoEm,
  };
}

@Injectable()
export class UsuarioRepositorioPrisma implements UsuarioRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async buscarPorId(id: string): Promise<Usuario | null> {
    const linha = await this.transacao.cliente.usuario.findUnique({ where: { id } });
    return linha === null ? null : paraEntidade(linha);
  }

  async buscarPorIdComBloqueio(id: string): Promise<Usuario | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM usuarios WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async buscarPorIds(ids: readonly string[]): Promise<Usuario[]> {
    const linhas = await this.transacao.cliente.usuario.findMany({
      where: { id: { in: [...ids] } },
    });
    return linhas.map(paraEntidade);
  }

  async buscarPorEmail(email: string): Promise<Usuario | null> {
    const linha = await this.transacao.cliente.usuario.findUnique({ where: { email } });
    return linha === null ? null : paraEntidade(linha);
  }

  async listarAtivosPorPerfilPlataforma(perfil: PerfilPlataforma): Promise<Usuario[]> {
    const linhas = await this.transacao.cliente.usuario.findMany({
      where: { perfilPlataforma: perfil, status: 'ATIVO' },
      orderBy: { criadoEm: 'asc' },
    });
    return linhas.map(paraEntidade);
  }

  /** Busca por nome ou e-mail com `ILIKE` (spec 010, RF16; índice de trigramas fica para depois). */
  async listarPlataforma(
    filtro: FiltroUsuariosPlataforma,
  ): Promise<{ itens: Usuario[]; total: number }> {
    const termo = filtro.busca?.trim();
    const where: Prisma.UsuarioWhereInput = {
      ...(termo === undefined || termo === ''
        ? {}
        : {
            OR: [
              { nome: { contains: termo, mode: 'insensitive' } },
              { email: { contains: termo.toLowerCase() } },
            ],
          }),
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
      ...(filtro.perfilPlataforma === undefined
        ? {}
        : { perfilPlataforma: filtro.perfilPlataforma }),
    };
    const [linhas, total] = await Promise.all([
      this.transacao.cliente.usuario.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      this.transacao.cliente.usuario.count({ where }),
    ]);
    return { itens: linhas.map(paraEntidade), total };
  }

  async inserir(usuario: Usuario): Promise<void> {
    try {
      await this.transacao.cliente.usuario.create({ data: paraLinha(usuario) });
    } catch (erro) {
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        throw IdentidadeErros.emailJaCadastrado();
      }
      throw erro;
    }
  }

  async salvar(usuario: Usuario): Promise<void> {
    const { id, ...dados } = paraLinha(usuario);
    await this.transacao.cliente.usuario.update({ where: { id }, data: dados });
  }
}
