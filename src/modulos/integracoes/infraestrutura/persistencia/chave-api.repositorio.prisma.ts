import { Injectable } from '@nestjs/common';
import type { ChaveApi as LinhaChaveApi } from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { ChaveApiRepositorio } from '../../aplicacao/portas/chave-api.repositorio';
import { ChaveApi } from '../../dominio/chave-api.entidade';
import { ListaIps } from '../../dominio/lista-ips.valor';

function chaveDaLinha(linha: LinhaChaveApi): ChaveApi {
  return ChaveApi.restaurar({
    id: linha.id,
    organizacaoId: linha.organizacaoId,
    nome: linha.nome,
    prefixo: linha.prefixo,
    hashSegredo: linha.hashSegredo,
    escopos: linha.escopos,
    ipsPermitidos: ListaIps.criar(linha.ipsPermitidos),
    criadaPorUsuarioId: linha.criadaPorUsuarioId,
    criadaEm: linha.criadaEm,
    revogadaEm: linha.revogadaEm,
    revogadaPorUsuarioId: linha.revogadaPorUsuarioId,
    ultimoUsoEm: linha.ultimoUsoEm,
    ultimoUsoIp: linha.ultimoUsoIp,
  });
}

function linhaDaChave(chave: ChaveApi): LinhaChaveApi {
  const props = chave.paraProps();
  return { ...props, escopos: [...props.escopos], ipsPermitidos: props.ipsPermitidos.paraTextos() };
}

/** Chaves de API (spec 009, `chaves_api`), no cliente da transação corrente. */
@Injectable()
export class ChaveApiRepositorioPrisma implements ChaveApiRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(chave: ChaveApi): Promise<void> {
    await this.transacao.cliente.chaveApi.create({ data: linhaDaChave(chave) });
  }

  async salvar(chave: ChaveApi): Promise<void> {
    const { id, ...dados } = linhaDaChave(chave);
    await this.transacao.cliente.chaveApi.update({ where: { id }, data: dados });
  }

  async buscarPorPrefixo(prefixo: string): Promise<ChaveApi | null> {
    const linha = await this.transacao.cliente.chaveApi.findUnique({ where: { prefixo } });
    return linha === null ? null : chaveDaLinha(linha);
  }

  async bloquearPorId(id: string): Promise<ChaveApi | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM chaves_api WHERE id = ${id}::uuid FOR UPDATE`;
    const linha = await this.transacao.cliente.chaveApi.findUnique({ where: { id } });
    return linha === null ? null : chaveDaLinha(linha);
  }

  async contarAtivasComBloqueio(organizacaoId: string): Promise<number> {
    // Trava a organização: duas criações simultâneas não passam juntas do limite (RF04).
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM organizacoes WHERE id = ${organizacaoId}::uuid FOR UPDATE`;
    return this.transacao.cliente.chaveApi.count({ where: { organizacaoId, revogadaEm: null } });
  }

  async listar(organizacaoId: string): Promise<ChaveApi[]> {
    const linhas = await this.transacao.cliente.chaveApi.findMany({
      where: { organizacaoId },
      orderBy: [{ criadaEm: 'desc' }, { id: 'desc' }],
    });
    return linhas.map(chaveDaLinha);
  }

  async registrarUso(chaveId: string, agora: Date, ip: string, usadoAntesDe: Date): Promise<void> {
    // Atualização condicional única (RF11): requisições simultâneas gravam uma vez.
    await this.transacao.cliente.chaveApi.updateMany({
      where: {
        id: chaveId,
        OR: [{ ultimoUsoEm: null }, { ultimoUsoEm: { lt: usadoAntesDe } }],
      },
      data: { ultimoUsoEm: agora, ultimoUsoIp: ip },
    });
  }
}
