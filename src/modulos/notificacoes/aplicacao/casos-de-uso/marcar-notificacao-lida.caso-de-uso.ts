import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { NotificacoesErros } from '../../dominio/notificacoes.erros';
import {
  NOTIFICACAO_REPOSITORIO,
  type NotificacaoRepositorio,
} from '../portas/notificacao.repositorio';

/** Marca uma notificação do próprio usuário como lida (RF26). */
@Injectable()
export class MarcarNotificacaoLidaCasoDeUso {
  constructor(
    @Inject(NOTIFICACAO_REPOSITORIO) private readonly notificacoes: NotificacaoRepositorio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async executar(entrada: { usuarioId: string; notificacaoId: string }): Promise<void> {
    const marcada = await this.notificacoes.marcarLida(
      entrada.usuarioId,
      entrada.notificacaoId,
      this.relogio.agora(),
    );
    if (!marcada) throw NotificacoesErros.naoEncontrada();
  }
}
