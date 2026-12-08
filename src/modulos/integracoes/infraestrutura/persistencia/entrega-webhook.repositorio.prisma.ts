import { Injectable } from '@nestjs/common';
import type {
  EntregaWebhook as LinhaEntregaWebhook,
  Prisma,
} from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type {
  EntregaWebhookRepositorio,
  FiltroEntregas,
  PaginaEntregas,
} from '../../aplicacao/portas/entrega-webhook.repositorio';
import {
  EntregaWebhook,
  type TentativaEntregaWebhook,
} from '../../dominio/entrega-webhook.entidade';
import { TIPOS_EVENTO_ENTREGA, type TipoEventoEntrega } from '../../dominio/tipo-evento-webhook';

function ehTipoEventoEntrega(valor: string): valor is TipoEventoEntrega {
  return (TIPOS_EVENTO_ENTREGA as readonly string[]).includes(valor);
}

function entregaDaLinha(linha: LinhaEntregaWebhook): EntregaWebhook {
  const { tipoEvento } = linha;
  if (!ehTipoEventoEntrega(tipoEvento)) {
    throw new Error(`entrega ${linha.id}: evento fora do catálogo`);
  }
  return EntregaWebhook.restaurar({ ...linha, tipoEvento });
}

/**
 * Entregas e tentativas de webhook (spec 009, `entregas_webhook` e
 * `tentativas_entrega_webhook`), no cliente da transação corrente.
 */
@Injectable()
export class EntregaWebhookRepositorioPrisma implements EntregaWebhookRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserirSeNova(entrega: EntregaWebhook): Promise<boolean> {
    // `skipDuplicates` (ON CONFLICT DO NOTHING) no único webhook + evento de origem (RF20):
    // não aborta a transação, ao contrário de um `create` que viola o único.
    const { count } = await this.transacao.cliente.entregaWebhook.createMany({
      data: [entrega.paraProps()],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async salvar(entrega: EntregaWebhook): Promise<void> {
    const { id, ...dados } = entrega.paraProps();
    await this.transacao.cliente.entregaWebhook.update({ where: { id }, data: dados });
  }

  async buscarPorId(id: string): Promise<EntregaWebhook | null> {
    const linha = await this.transacao.cliente.entregaWebhook.findUnique({ where: { id } });
    return linha === null ? null : entregaDaLinha(linha);
  }

  async bloquearPorId(id: string): Promise<EntregaWebhook | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM entregas_webhook WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async registrarTentativa(tentativa: TentativaEntregaWebhook): Promise<void> {
    await this.transacao.cliente.tentativaEntregaWebhook.create({ data: tentativa });
  }

  async listar(filtro: FiltroEntregas): Promise<PaginaEntregas> {
    const where: Prisma.EntregaWebhookWhereInput = {
      webhookId: filtro.webhookId,
      ...(filtro.status === undefined ? {} : { status: filtro.status }),
      ...(filtro.tipoEvento === undefined ? {} : { tipoEvento: filtro.tipoEvento }),
    };
    const [linhas, total] = await Promise.all([
      this.transacao.cliente.entregaWebhook.findMany({
        where,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (filtro.pagina - 1) * filtro.tamanho,
        take: filtro.tamanho,
      }),
      this.transacao.cliente.entregaWebhook.count({ where }),
    ]);
    return { itens: linhas.map(entregaDaLinha), total };
  }

  tentativas(entregaId: string): Promise<TentativaEntregaWebhook[]> {
    return this.transacao.cliente.tentativaEntregaWebhook.findMany({
      where: { entregaId },
      orderBy: { numero: 'asc' },
    });
  }

  async apagarCriadasAntes(limite: Date): Promise<number> {
    const { count } = await this.transacao.cliente.entregaWebhook.deleteMany({
      where: { criadoEm: { lt: limite } },
    });
    return count;
  }
}
