import { Injectable } from '@nestjs/common';
import { Dinheiro } from '../../../../compartilhado/dominio/dinheiro';
import type {
  Prisma,
  Recarga as LinhaRecarga,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  FiltroRecargas,
  RecargaRepositorio,
  ResumoRecargas,
} from '../../aplicacao/portas/recarga.repositorio';
import { type AdaptadorPix, Recarga } from '../../dominio/recarga.entidade';

export function recargaDaLinha(linha: LinhaRecarga): Recarga {
  return Recarga.reconstituir({
    id: linha.id,
    organizacaoId: linha.organizacaoId,
    usuarioId: linha.usuarioId,
    valor: Dinheiro.deCentavos(linha.valorCentavos),
    status: linha.status,
    adaptador: linha.adaptador,
    referenciaGateway: linha.referenciaGateway,
    pagamentoGatewayId: linha.pagamentoGatewayId,
    copiaECola: linha.copiaECola,
    qrCodeBase64: linha.qrCodeBase64,
    linkPagamento: linha.linkPagamento,
    expiraEm: linha.expiraEm,
    confirmadaEm: linha.confirmadaEm,
    valorPago:
      linha.valorPagoCentavos === null ? null : Dinheiro.deCentavos(linha.valorPagoCentavos),
    situacaoGateway: linha.situacaoGateway,
    motivoAnalise: linha.motivoAnalise,
    criadoEm: linha.criadoEm,
    atualizadoEm: linha.atualizadoEm,
  });
}

export function linhaDaRecarga(recarga: Recarga): LinhaRecarga {
  const props = recarga.paraProps();
  return {
    id: props.id,
    organizacaoId: props.organizacaoId,
    usuarioId: props.usuarioId,
    valorCentavos: props.valor.centavos,
    status: props.status,
    adaptador: props.adaptador,
    referenciaGateway: props.referenciaGateway,
    pagamentoGatewayId: props.pagamentoGatewayId,
    copiaECola: props.copiaECola,
    qrCodeBase64: props.qrCodeBase64,
    linkPagamento: props.linkPagamento,
    expiraEm: props.expiraEm,
    confirmadaEm: props.confirmadaEm,
    valorPagoCentavos: props.valorPago?.centavos ?? null,
    situacaoGateway: props.situacaoGateway,
    motivoAnalise: props.motivoAnalise,
    criadoEm: props.criadoEm,
    atualizadoEm: props.atualizadoEm,
  };
}

/** Recargas (spec 004), no cliente da transação corrente. */
@Injectable()
export class RecargaRepositorioPrisma implements RecargaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(recarga: Recarga): Promise<void> {
    await this.transacao.cliente.recarga.create({ data: linhaDaRecarga(recarga) });
  }

  async salvar(recarga: Recarga): Promise<void> {
    const { id, ...dados } = linhaDaRecarga(recarga);
    await this.transacao.cliente.recarga.update({ where: { id }, data: dados });
  }

  async buscarPorId(id: string): Promise<Recarga | null> {
    const linha = await this.transacao.cliente.recarga.findUnique({ where: { id } });
    return linha === null ? null : recargaDaLinha(linha);
  }

  async bloquearPorId(id: string): Promise<Recarga | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM recargas WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async buscarPorReferencia(
    adaptador: AdaptadorPix,
    referenciaGateway: string,
  ): Promise<Recarga | null> {
    const linha = await this.transacao.cliente.recarga.findUnique({
      where: { adaptador_referenciaGateway: { adaptador, referenciaGateway } },
    });
    return linha === null ? null : recargaDaLinha(linha);
  }

  async listar(filtro: FiltroRecargas): Promise<{ itens: Recarga[]; total: number }> {
    const where: Prisma.RecargaWhereInput = {
      ...(filtro.organizacaoId === null ? {} : { organizacaoId: filtro.organizacaoId }),
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
      ...(filtro.inicio === undefined && filtro.fim === undefined
        ? {}
        : {
            criadoEm: {
              ...(filtro.inicio === undefined ? {} : { gte: filtro.inicio }),
              ...(filtro.fim === undefined ? {} : { lt: filtro.fim }),
            },
          }),
    };
    const [linhas, total] = await Promise.all([
      this.transacao.cliente.recarga.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      this.transacao.cliente.recarga.count({ where }),
    ]);
    return { itens: linhas.map(recargaDaLinha), total };
  }

  async resumirConfirmadas(inicio: Date, fim: Date): Promise<ResumoRecargas> {
    const resultado = await this.transacao.cliente.recarga.aggregate({
      where: { status: 'CONFIRMADA', confirmadaEm: { gte: inicio, lt: fim } },
      _count: { _all: true },
      _sum: { valorCentavos: true },
    });
    return {
      quantidade: resultado._count._all,
      valorCentavos: resultado._sum.valorCentavos ?? 0n,
    };
  }

  async pendentesMaisAntigas(limite: number): Promise<Recarga[]> {
    const linhas = await this.transacao.cliente.recarga.findMany({
      where: { status: 'PENDENTE' },
      orderBy: { criadoEm: 'asc' },
      take: limite,
    });
    return linhas.map(recargaDaLinha);
  }
}
