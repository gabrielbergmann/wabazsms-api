import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../../compartilhado/aplicacao/cifrador.porta';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import {
  REGISTRADOR_AUDITORIA,
  type RegistradorAuditoria,
} from '../../../../compartilhado/aplicacao/registrador-auditoria.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { IntegracoesErros } from '../../dominio/integracoes.erros';
import type { TipoEventoWebhook } from '../../dominio/tipo-evento-webhook';
import { UrlWebhook } from '../../dominio/url-webhook.valor';
import { WebhookSaida } from '../../dominio/webhook-saida.entidade';
import { OPCOES_INTEGRACOES, type OpcoesIntegracoes } from '../opcoes-integracoes';
import {
  SEGREDOS_INTEGRACOES,
  type SegredosIntegracoesPorta,
} from '../portas/segredos-integracoes.porta';
import { VALIDADOR_DESTINO, type ValidadorDestinoPorta } from '../portas/validador-destino.porta';
import {
  WEBHOOK_SAIDA_REPOSITORIO,
  type WebhookSaidaRepositorio,
} from '../portas/webhook-saida.repositorio';
import {
  contextoSegredoWebhook,
  hostDaUrl,
  rastreioAuditoria,
  regrasUrl,
  type WebhookVisao,
  visaoWebhook,
} from './visoes-integracoes';

export interface EntradaCriarWebhook {
  organizacaoId: string;
  usuarioId: string;
  url: string;
  descricao?: string | null;
  eventos: readonly TipoEventoWebhook[];
  ip?: string;
  rastreio?: string;
}

export interface WebhookCriado {
  visao: WebhookVisao;
  /** `whsec_...`: devolvido só nesta resposta; no banco fica cifrado (RF17). */
  segredo: string;
}

/** RF17 a RF19: valida a URL, gera o segredo, guarda cifrado e respeita o limite. */
@Injectable()
export class CriarWebhookCasoDeUso {
  constructor(
    @Inject(WEBHOOK_SAIDA_REPOSITORIO) private readonly webhooks: WebhookSaidaRepositorio,
    @Inject(SEGREDOS_INTEGRACOES) private readonly segredos: SegredosIntegracoesPorta,
    @Inject(VALIDADOR_DESTINO) private readonly validador: ValidadorDestinoPorta,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(REGISTRADOR_AUDITORIA) private readonly auditoria: RegistradorAuditoria,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(OPCOES_INTEGRACOES) private readonly opcoes: OpcoesIntegracoes,
  ) {}

  async executar(entrada: EntradaCriarWebhook): Promise<WebhookCriado> {
    const url = UrlWebhook.criar(entrada.url, regrasUrl(this.opcoes, this.validador));
    const segredo = this.segredos.gerarSegredoWebhook();
    const webhook = await this.transacao.emTransacao(async () => {
      const existentes = await this.webhooks.contarComBloqueio(entrada.organizacaoId);
      if (existentes >= this.opcoes.webhooksMaximoPorOrganizacao) {
        throw IntegracoesErros.limiteWebhooks(this.opcoes.webhooksMaximoPorOrganizacao);
      }
      const id = this.geradorId.gerar();
      const novo = WebhookSaida.criar({
        id,
        organizacaoId: entrada.organizacaoId,
        url,
        descricao: entrada.descricao ?? null,
        eventos: entrada.eventos,
        segredoCifrado: this.cifrador.cifrar(segredo, contextoSegredoWebhook(id)),
        criadoPorUsuarioId: entrada.usuarioId,
        agora: this.relogio.agora(),
      });
      await this.webhooks.inserir(novo);
      await this.auditoria.registrar({
        acao: 'integracoes.webhook_criado',
        atorTipo: 'USUARIO',
        atorId: entrada.usuarioId,
        organizacaoId: entrada.organizacaoId,
        recursoTipo: 'webhook',
        recursoId: id,
        ...rastreioAuditoria(entrada),
        dados: { host: hostDaUrl(novo.url), eventos: visaoWebhook(novo).eventos },
      });
      return novo;
    });
    return { visao: visaoWebhook(webhook), segredo };
  }
}
