import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { EventoPedidoRepositorio } from '../../aplicacao/portas/evento-pedido.repositorio';
import type { DadosEventoPedido, EventoPedido } from '../../dominio/evento-pedido';

/** Lê os campos conhecidos de `dados`; o resto é ignorado (RNF06: nunca há código). */
export function dadosDoEvento(valor: Prisma.JsonValue): DadosEventoPedido {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) return {};
  const { numeroTelefone, ordemTentativa, motivo, valorCentavos } = valor;
  const dados: DadosEventoPedido = {};
  if (typeof numeroTelefone === 'string') dados.numeroTelefone = numeroTelefone;
  if (typeof ordemTentativa === 'number') dados.ordemTentativa = ordemTentativa;
  if (typeof motivo === 'string') dados.motivo = motivo;
  if (typeof valorCentavos === 'string') dados.valorCentavos = valorCentavos;
  return dados;
}

/** Linha do tempo do pedido (RF22), só inserção. */
@Injectable()
export class EventoPedidoRepositorioPrisma implements EventoPedidoRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(eventos: readonly EventoPedido[]): Promise<void> {
    if (eventos.length === 0) return;
    await this.transacao.cliente.eventoPedido.createMany({
      data: eventos.map((evento) => ({
        id: evento.id,
        pedidoId: evento.pedidoId,
        tipo: evento.tipo,
        ocorridoEm: evento.ocorridoEm,
        dados: { ...evento.dados },
      })),
    });
  }

  async listarDoPedido(pedidoId: string): Promise<EventoPedido[]> {
    const linhas = await this.transacao.cliente.eventoPedido.findMany({
      where: { pedidoId },
      orderBy: [{ ocorridoEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map((linha) => ({
      id: linha.id,
      pedidoId: linha.pedidoId,
      tipo: linha.tipo,
      ocorridoEm: linha.ocorridoEm,
      dados: dadosDoEvento(linha.dados),
    }));
  }
}
