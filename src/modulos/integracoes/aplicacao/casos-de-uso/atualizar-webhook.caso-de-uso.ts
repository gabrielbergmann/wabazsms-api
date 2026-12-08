import { Inject, Injectable } from '@nestjs/common';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import type { TipoEventoWebhook } from '../../dominio/tipo-evento-webhook';
import { UrlWebhook } from '../../dominio/url-webhook.valor';
import type { AlteracaoWebhook } from '../../dominio/webhook-saida.entidade';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../opcoes-integracoes';
import { VALIDADOR_DESTINO, type ValidadorDestinoPorta } from '../portas/validador-destino.porta';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import {
  hostDaUrl,
  rastreioAuditoria,
  regrasUrl,
  type WebhookVisao,
  visaoWebhook,
  webhookDaOrganizacao,
} from './visoes-integracoes';

export interface EntradaAtualizarWebhook {
  organizacaoId: string;
  webhookId: string;
  usuarioId: string;
  url?: string;
  descricao?: string | null;
  eventos?: readonly TipoEventoWebhook[];
  ativo?: boolean;
  ip?: string;
  rastreio?: string;
}

/** RF19: altera URL, descrição, eventos e situação; reativar zera as falhas seguidas. */
@Injectable()
export class AtualizarWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(VALIDADOR_DESTINO) private readonly validador: ValidadorDestinoPorta,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
  ) {}

  async executar(entrada: EntradaAtualizarWebhook): Promise<WebhookVisao> {
    const alteracao: AlteracaoWebhook = {
      ...(entrada.url === undefined
        ? {}
        : { url: UrlWebhook.criar(entrada.url, regrasUrl(this.opcoes, this.validador)) }),
      ...(entrada.descricao === undefined ? {} : { descricao: entrada.descricao }),
      ...(entrada.eventos === undefined ? {} : { eventos: entrada.eventos }),
      ...(entrada.ativo === undefined ? {} : { ativo: entrada.ativo }),
    };
    const webhook = await this.transacao.emTransacao(async () => {
      const atual = webhookDaOrganizacao(
        await this.webhooks.bloquearPorId(entrada.webhookId),
        entrada.organizacaoId,
      );
      atual.alterar(alteracao, this.relogio.agora());
      await this.webhooks.salvar(atual);
      await this.auditoria.registrar({
        acao: 'integracoes.webhook_atualizado',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'webhook',
        recursoId: atual.id,
        ...rastreioAuditoria(entrada),
        dados: {
          campos: Object.keys(alteracao),
          host: hostDaUrl(atual.url),
          ativo: atual.ativo,
        },
      });
      return atual;
    });
    return visaoWebhook(webhook);
  }
}
