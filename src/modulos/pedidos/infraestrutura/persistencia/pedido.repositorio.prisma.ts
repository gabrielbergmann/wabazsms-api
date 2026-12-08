import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import {
  type Pedido as LinhaPedido,
  Prisma,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  ContagemPorStatus,
  FiltroPedidos,
  PaginaPedidos,
  PedidoRepositorio,
} from '../../aplicacao/portas/pedido.repositorio';
import { Pedido, type StatusPedido } from '../../dominio/pedido.entidade';
import type { AtivacaoWabaPedido } from '../../dominio/pedidos.eventos';

function ativacaoDaLinha(valor: Prisma.JsonValue | null): AtivacaoWabaPedido | null {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) return null;
  const { wabaId, nomeExibicao } = valor;
  return typeof wabaId === 'string' && typeof nomeExibicao === 'string'
    ? { wabaId, nomeExibicao }
    : null;
}

export function pedidoDaLinha(linha: LinhaPedido): Pedido {
  return Pedido.reconstituir({
    id: linha.id,
    organizacaoId: linha.organizacaoId,
    usuarioId: linha.usuarioId,
    chaveApiId: linha.chaveApiId,
    nivel: linha.nivel,
    status: linha.status,
    motivoCancelamento: linha.motivoCancelamento,
    preco: Dinheiro.deCentavos(linha.precoCentavos),
    numeroTelefone: linha.numeroTelefone,
    tentativaAtualId: linha.tentativaAtualId,
    tentativaAtualOrdem: linha.tentativaAtualOrdem,
    tentativasMaximas: linha.tentativasMaximas,
    janelaExpiraEm: linha.janelaExpiraEm,
    tentativaPrazoEm: linha.tentativaPrazoEm,
    cancelavelApos: linha.cancelavelApos,
    suportaNovoSms: linha.suportaNovoSms,
    codigoRecebido: linha.codigoRecebido,
    codigoRecebidoEm: linha.codigoRecebidoEm,
    codigoApagadoEm: linha.codigoApagadoEm,
    novoSmsSolicitadoEm: linha.novoSmsSolicitadoEm,
    ativacaoWaba: ativacaoDaLinha(linha.ativacaoWaba),
    aceiteVendaConcluidaEm: linha.aceiteVendaConcluidaEm,
    finalizadoEm: linha.finalizadoEm,
    estorno: linha.estornoCentavos === null ? null : Dinheiro.deCentavos(linha.estornoCentavos),
    estornadoEm: linha.estornadoEm,
    criadoEm: linha.criadoEm,
    atualizadoEm: linha.atualizadoEm,
  });
}

function dadosDoPedido(pedido: Pedido): Prisma.PedidoUncheckedCreateInput {
  const props = pedido.paraProps();
  return {
    id: props.id,
    organizacaoId: props.organizacaoId,
    usuarioId: props.usuarioId,
    chaveApiId: props.chaveApiId,
    nivel: props.nivel,
    status: props.status,
    motivoCancelamento: props.motivoCancelamento,
    precoCentavos: props.preco.centavos,
    numeroTelefone: props.numeroTelefone,
    tentativaAtualId: props.tentativaAtualId,
    tentativaAtualOrdem: props.tentativaAtualOrdem,
    tentativasMaximas: props.tentativasMaximas,
    janelaExpiraEm: props.janelaExpiraEm,
    tentativaPrazoEm: props.tentativaPrazoEm,
    cancelavelApos: props.cancelavelApos,
    suportaNovoSms: props.suportaNovoSms,
    codigoRecebido: props.codigoRecebido,
    codigoRecebidoEm: props.codigoRecebidoEm,
    codigoApagadoEm: props.codigoApagadoEm,
    novoSmsSolicitadoEm: props.novoSmsSolicitadoEm,
    ativacaoWaba:
      props.ativacaoWaba === null
        ? Prisma.DbNull
        : { wabaId: props.ativacaoWaba.wabaId, nomeExibicao: props.ativacaoWaba.nomeExibicao },
    aceiteVendaConcluidaEm: props.aceiteVendaConcluidaEm,
    finalizadoEm: props.finalizadoEm,
    estornoCentavos: props.estorno?.centavos ?? null,
    estornadoEm: props.estornadoEm,
    criadoEm: props.criadoEm,
    atualizadoEm: props.atualizadoEm,
  };
}

/**
 * Pedidos (spec 006), no cliente da transação corrente. Bloqueio e contagem em `$queryRaw`
 * (o TypedSQL precisa de banco para gerar, ADR-003.12 da spec 001).
 */
@Injectable()
export class PedidoRepositorioPrisma implements PedidoRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(pedido: Pedido): Promise<void> {
    await this.transacao.cliente.pedido.create({ data: dadosDoPedido(pedido) });
  }

  async salvar(pedido: Pedido): Promise<void> {
    const { id, ...dados } = dadosDoPedido(pedido);
    await this.transacao.cliente.pedido.update({ where: { id }, data: dados });
  }

  async buscarPorId(id: string): Promise<Pedido | null> {
    const linha = await this.transacao.cliente.pedido.findUnique({ where: { id } });
    return linha === null ? null : pedidoDaLinha(linha);
  }

  async bloquearPorId(id: string): Promise<Pedido | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM pedidos WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async contarEmAndamento(organizacaoId: string): Promise<number> {
    const [linha] = await this.transacao.cliente.$queryRaw<{ total: bigint }[]>`
      SELECT count(*) AS total FROM pedidos
      WHERE organizacao_id = ${organizacaoId}::uuid
        AND status IN ('CRIADO', 'AGUARDANDO_CODIGO')`;
    return Number(linha?.total ?? 0n);
  }

  async listar(filtro: FiltroPedidos): Promise<PaginaPedidos> {
    const where: Prisma.PedidoWhereInput = {
      ...(filtro.organizacaoId === null ? {} : { organizacaoId: filtro.organizacaoId }),
      ...(filtro.status === undefined ? {} : { status: { in: [...filtro.status] } }),
      ...(filtro.nivel === undefined ? {} : { nivel: filtro.nivel }),
      ...(filtro.usuarioId === undefined ? {} : { usuarioId: filtro.usuarioId }),
      ...(filtro.inicio === undefined && filtro.fim === undefined
        ? {}
        : {
            criadoEm: {
              ...(filtro.inicio === undefined ? {} : { gte: filtro.inicio }),
              ...(filtro.fim === undefined ? {} : { lt: filtro.fim }),
            },
          }),
    };
    const cliente = this.transacao.cliente;
    const [linhas, total] = await Promise.all([
      cliente.pedido.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      cliente.pedido.count({ where }),
    ]);
    return { itens: linhas.map(pedidoDaLinha), total };
  }

  async contarPorStatus(inicio: Date, fim: Date): Promise<ContagemPorStatus> {
    const linhas = await this.transacao.cliente.$queryRaw<
      { status: StatusPedido; total: bigint }[]
    >`
      SELECT status, count(*) AS total FROM pedidos
      WHERE criado_em >= ${inicio} AND criado_em < ${fim}
      GROUP BY status`;
    return Object.fromEntries(linhas.map((linha) => [linha.status, Number(linha.total)]));
  }

  async criadosAntesDe(instante: Date, limite: number): Promise<Pedido[]> {
    return this.buscar({ status: 'CRIADO', criadoEm: { lt: instante } }, limite);
  }

  async aguardandoCodigo(limite: number): Promise<Pedido[]> {
    return this.buscar({ status: 'AGUARDANDO_CODIGO' }, limite);
  }

  async aguardandoComPrazoVencido(instante: Date, limite: number): Promise<Pedido[]> {
    return this.buscar(
      {
        status: 'AGUARDANDO_CODIGO',
        OR: [{ tentativaPrazoEm: { lt: instante } }, { janelaExpiraEm: { lt: instante } }],
      },
      limite,
    );
  }

  async comCodigoEJanelaVencida(instante: Date, limite: number): Promise<Pedido[]> {
    return this.buscar({ status: 'CODIGO_RECEBIDO', janelaExpiraEm: { lt: instante } }, limite);
  }

  async apagarCodigosRecebidosAntesDe(limite: Date, agora: Date): Promise<number> {
    const { count } = await this.transacao.cliente.pedido.updateMany({
      where: { codigoRecebido: { not: null }, codigoRecebidoEm: { lt: limite } },
      data: { codigoRecebido: null, codigoApagadoEm: agora, atualizadoEm: agora },
    });
    return count;
  }

  private async buscar(where: Prisma.PedidoWhereInput, limite: number): Promise<Pedido[]> {
    const linhas = await this.transacao.cliente.pedido.findMany({
      where,
      orderBy: { criadoEm: 'asc' },
      take: limite,
    });
    return linhas.map(pedidoDaLinha);
  }
}
