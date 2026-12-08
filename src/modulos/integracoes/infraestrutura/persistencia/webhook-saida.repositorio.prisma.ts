import { Injectable } from '@nestjs/common';
import type { WebhookSaida as LinhaWebhookSaida } from '../../../../compartilhado/infraestrutura/prisma/gerado/client';
import { TransacaoPrisma } from '../../../../compartilhado/infraestrutura/prisma/transacao.prisma';
import type { WebhookSaidaRepositorio } from '../../aplicacao/portas/webhook-saida.repositorio';
import { ehTipoEventoWebhook, type TipoEventoWebhook } from '../../dominio/tipo-evento-webhook';
import { WebhookSaida } from '../../dominio/webhook-saida.entidade';

function webhookDaLinha(linha: LinhaWebhookSaida): WebhookSaida {
  const eventos = linha.eventos.filter(ehTipoEventoWebhook);
  if (eventos.length !== linha.eventos.length) {
    throw new Error(`webhook ${linha.id}: evento fora do catálogo`);
  }
  return WebhookSaida.restaurar({ ...linha, eventos });
}

function linhaDoWebhook(webhook: WebhookSaida): LinhaWebhookSaida {
  const props = webhook.paraProps();
  return { ...props, eventos: [...props.eventos] };
}

/** Webhooks de saída (spec 009, `webhooks_saida`), no cliente da transação corrente. */
@Injectable()
export class WebhookSaidaRepositorioPrisma implements WebhookSaidaRepositorio {
  constructor(private readonly transacao: TransacaoPrisma) {}

  async inserir(webhook: WebhookSaida): Promise<void> {
    await this.transacao.cliente.webhookSaida.create({ data: linhaDoWebhook(webhook) });
  }

  async salvar(webhook: WebhookSaida): Promise<void> {
    const { id, ...dados } = linhaDoWebhook(webhook);
    await this.transacao.cliente.webhookSaida.update({ where: { id }, data: dados });
  }

  async buscarPorId(id: string): Promise<WebhookSaida | null> {
    const linha = await this.transacao.cliente.webhookSaida.findUnique({ where: { id } });
    return linha === null ? null : webhookDaLinha(linha);
  }

  async bloquearPorId(id: string): Promise<WebhookSaida | null> {
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM webhooks_saida WHERE id = ${id}::uuid FOR UPDATE`;
    return this.buscarPorId(id);
  }

  async contarComBloqueio(organizacaoId: string): Promise<number> {
    // Trava a organização: dois cadastros simultâneos não passam juntos do limite (RF19).
    await this.transacao.cliente
      .$queryRaw`SELECT id FROM organizacoes WHERE id = ${organizacaoId}::uuid FOR UPDATE`;
    return this.transacao.cliente.webhookSaida.count({ where: { organizacaoId } });
  }

  async listar(organizacaoId: string): Promise<WebhookSaida[]> {
    const linhas = await this.transacao.cliente.webhookSaida.findMany({
      where: { organizacaoId },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(webhookDaLinha);
  }

  async inscritosAtivos(organizacaoId: string, tipo: TipoEventoWebhook): Promise<WebhookSaida[]> {
    const linhas = await this.transacao.cliente.webhookSaida.findMany({
      where: { organizacaoId, ativo: true, eventos: { has: tipo } },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(webhookDaLinha);
  }

  async remover(id: string): Promise<void> {
    await this.transacao.cliente.webhookSaida.delete({ where: { id } });
  }
}
