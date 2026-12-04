import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  type EscopoNotificacoes,
  NOTIFICACAO_REPOSITORIO,
  type NotificacaoRepositorio,
} from '../portas/notificacao.repositorio';

/** Marca como lidas todas as que o usuário vê na organização ativa (RF26). */
@Injectable()
export class MarcarTodasNotificacoesLidasCasoDeUso {
  constructor(
    @Inject(NOTIFICACAO_REPOSITORIO) private readonly notificacoes: NotificacaoRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(escopo: EscopoNotificacoes): Promise<{ marcadas: number }> {
    return { marcadas: await this.notificacoes.marcarTodasLidas(escopo, this.relogio.agora()) };
  }
}
