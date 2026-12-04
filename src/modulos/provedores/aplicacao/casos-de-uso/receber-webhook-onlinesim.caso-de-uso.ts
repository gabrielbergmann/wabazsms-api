import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { ProvedoresErros } from '../../dominio/provedores.erros';
import {
  AGENDADOR_TENTATIVAS,
  type AgendadorTentativasPorta,
} from '../portas/agendador-tentativas.porta';
import { PROVEDOR_REPOSITORIO, type ProvedorRepositorio } from '../portas/provedor.repositorio';
import { TENTATIVA_REPOSITORIO, type TentativaRepositorio } from '../portas/tentativa.repositorio';
import { TOKEN_WEBHOOK, type TokenWebhookPorta } from '../portas/token-webhook.porta';
import type { ResultadoWebhook } from './receber-webhook-chipsms.caso-de-uso';

export interface WebhookOnlineSimEntrada {
  token: string;
  /** Corpo já lido pela borda; `null` se não tiver o formato esperado. */
  aviso: { tipo: string; operacaoId: string } | null;
}

/**
 * Webhook da OnlineSim (fluxo 8; RF16): o token secreto do caminho é conferido pelo hash em
 * tempo constante; o corpo, sem assinatura, é só aviso e vira uma consulta `getState`.
 */
@Injectable()
export class ReceberWebhookOnlineSimCasoDeUso {
  constructor(
    @Inject(PROVEDOR_REPOSITORIO) private readonly provedores: ProvedorRepositorio,
    @Inject(TENTATIVA_REPOSITORIO) private readonly tentativas: TentativaRepositorio,
    @Inject(AGENDADOR_TENTATIVAS) private readonly agendador: AgendadorTentativasPorta,
    @Inject(TOKEN_WEBHOOK) private readonly token: TokenWebhookPorta,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: WebhookOnlineSimEntrada): Promise<ResultadoWebhook> {
    const provedor = await this.provedores.buscarPorCodigo('ONLINESIM');
    const hash = provedor?.dados.tokenWebhookHash ?? null;
    if (provedor === null || hash === null || !this.token.confere(entrada.token, hash)) {
      throw ProvedoresErros.webhookTokenInvalido();
    }
    if (entrada.aviso?.tipo !== 'receiving_sms') return 'IGNORADA';
    const tentativa = await this.tentativas.buscarPorReferencia(
      provedor.id,
      entrada.aviso.operacaoId,
    );
    if (tentativa === null) return 'DESCONHECIDA';
    await this.agendador.agendarConsultaWebhook(
      tentativa.id,
      `onlinesim-${String(this.relogio.agora().getTime())}`,
    );
    return 'ENFILEIRADA';
  }
}
