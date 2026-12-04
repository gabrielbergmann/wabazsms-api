import { Inject, Injectable } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import { CriarNotificacaoCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import type {
  NotificacaoPlataforma,
  NotificadorPlataformaPorta,
} from '../../aplicacao/portas/notificador-plataforma.porta';

/**
 * Avisos de provedor para os Super Admins pela notificação no app da spec 003 (sem
 * organização: não vai pelo SSE, ADR-007 da 003). A chave de deduplicação leva o dia, para o
 * mesmo aviso não se repetir no dia mas voltar se o problema voltar depois.
 */
@Injectable()
export class NotificadorNotificacoesAdaptador implements NotificadorPlataformaPorta {
  constructor(
    private readonly criarNotificacao: CriarNotificacaoCasoDeUso,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async notificarSuperAdmins(notificacao: NotificacaoPlataforma): Promise<void> {
    const dia = this.relogio.agora().toISOString().slice(0, 10);
    const referencia = { tipo: 'provedor', id: notificacao.provedor };
    await this.criarNotificacao.executar({
      organizacaoId: null,
      tipo: notificacao.tipo,
      titulo: notificacao.titulo,
      mensagem: notificacao.mensagem,
      link: notificacao.link,
      referencia,
      destinatarios: { perfilPlataforma: 'SUPER_ADMIN' },
      chaveDeduplicacao: `${notificacao.tipo}:provedor:${notificacao.provedor}:${dia}`,
    });
  }
}
