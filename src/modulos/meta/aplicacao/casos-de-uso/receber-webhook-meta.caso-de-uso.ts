import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MetaErros } from '../../dominio/meta.erros';
import { OPCOES_META, type OpcoesMeta } from '../opcoes-meta';
import { AGENDADOR_META, type AgendadorMetaPorta } from '../portas/agendador-meta.porta';
import {
  ASSINATURA_WEBHOOK_META,
  type AssinaturaWebhookMetaPorta,
  DEDUPLICADOR_WEBHOOK_META,
  type DeduplicadorWebhookMetaPorta,
} from '../portas/webhook-meta.porta';

/** A Meta reenvia por até 7 dias e não assina carimbo de tempo (ADR-007). */
export const DEDUPLICACAO_WEBHOOK_META_SEGUNDOS = 7 * 24 * 60 * 60;

/**
 * Entrega do webhook da Meta (RF26, RF27): confere `X-Hub-Signature-256` sobre o corpo bruto,
 * descarta repetição por 7 dias e enfileira. Não processa nada aqui (RNF02).
 */
@Injectable()
export class ReceberWebhookMetaCasoDeUso {
  constructor(
    @Inject(OPCOES_META) private readonly opcoes: OpcoesMeta,
    @Inject(ASSINATURA_WEBHOOK_META) private readonly assinatura: AssinaturaWebhookMetaPorta,
    @Inject(DEDUPLICADOR_WEBHOOK_META) private readonly deduplicador: DeduplicadorWebhookMetaPorta,
    @Inject(AGENDADOR_META) private readonly agendador: AgendadorMetaPorta,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReceberWebhookMetaCasoDeUso.name);
  }

  async executar(entrada: {
    corpoBruto: Uint8Array | null;
    cabecalhoAssinatura: string | undefined;
    corpo: unknown;
  }): Promise<'ENFILEIRADO' | 'REPETIDO'> {
    if (!this.opcoes.habilitado) throw MetaErros.webhookDesativado();
    const { corpoBruto } = entrada;
    if (corpoBruto === null || !this.assinatura.confere(corpoBruto, entrada.cabecalhoAssinatura)) {
      this.logger.warn(
        { assinaturaPresente: entrada.cabecalhoAssinatura !== undefined },
        'webhook da meta com assinatura invalida',
      );
      throw MetaErros.assinaturaWebhookInvalida();
    }
    const resumo = this.assinatura.resumo(corpoBruto);
    if (!(await this.deduplicador.marcarSeNova(resumo, DEDUPLICACAO_WEBHOOK_META_SEGUNDOS))) {
      return 'REPETIDO';
    }
    try {
      await this.agendador.processarWebhook(resumo, entrada.corpo);
    } catch (erro) {
      await this.deduplicador.esquecer(resumo);
      throw erro;
    }
    return 'ENFILEIRADO';
  }
}
