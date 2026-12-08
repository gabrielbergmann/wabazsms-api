import { Inject, Injectable } from '@nestjs/common';
import { MetaErros } from '../../dominio/meta.erros';
import { OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import {
  ASSINATURA_WEBHOOK_META,
  type AssinaturaWebhookMetaPorta,
} from '../portas/webhook-meta.porta';

/** Verificação do webhook pela Meta (RF25): devolve o `hub.challenge` se o token conferir. */
@Injectable()
export class VerificarWebhookMetaCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(ASSINATURA_WEBHOOK_META) private readonly assinatura: AssinaturaWebhookMetaPorta,
  ) {}

  executar(entrada: {
    modo: string | undefined;
    token: string | undefined;
    desafio: string | undefined;
  }): string {
    if (!this.opcoes.habilitado) throw MetaErros.webhookDesativado();
    const esperado = this.opcoes.tokenVerificacaoWebhook;
    if (
      entrada.modo === 'subscribe' &&
      entrada.token !== undefined &&
      entrada.desafio !== undefined &&
      esperado !== null &&
      this.assinatura.tokenConfere(entrada.token, esperado)
    ) {
      return entrada.desafio;
    }
    throw MetaErros.verificacaoWebhookInvalida();
  }
}
