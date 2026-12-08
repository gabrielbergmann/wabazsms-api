import { Injectable } from '@nestjs/common';
import { CriarNotificacaoCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import type {
  AvisoVencimentoLanding,
  NotificadorLandingsPorta,
} from '../../aplicacao/portas/notificador-landings.porta';

export const TIPO_NOTIFICACAO_PERTO_DE_VENCER = 'landing.perto_de_vencer';

/** Permissão que só o Admin tem (catálogo da 003): os Admins da organização recebem o aviso. */
const PERMISSAO_ADMIN = 'equipe:gerenciar';

const FORMATO_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * RF20: notificação no app para quem publicou e para os Admins. A chave de deduplicação é a
 * mesma nos dois envios (por usuário e vencimento), então quem é as duas coisas recebe uma só.
 */
@Injectable()
export class NotificadorLandingsAdaptador implements NotificadorLandingsPorta {
  constructor(private readonly criarNotificacao: CriarNotificacaoCasoDeUso) {}

  async avisarPertoDeVencer(aviso: AvisoVencimentoLanding): Promise<void> {
    const base = {
      organizacaoId: aviso.organizacaoId,
      tipo: TIPO_NOTIFICACAO_PERTO_DE_VENCER,
      titulo: 'Landing perto de vencer',
      mensagem: `A landing "${aviso.nome}" sai do ar em ${FORMATO_HORA.format(aviso.venceEm)}. Renove para manter no ar.`,
      link: `/landings/${aviso.landingId}`,
      referencia: { tipo: 'landing', id: aviso.landingId },
      chaveDeduplicacao: `${TIPO_NOTIFICACAO_PERTO_DE_VENCER}:landing:${aviso.landingId}:${String(aviso.venceEm.getTime())}`,
    };
    if (aviso.publicadorId !== null) {
      await this.criarNotificacao.executar({
        ...base,
        destinatarios: { usuarioIds: [aviso.publicadorId] },
      });
    }
    await this.criarNotificacao.executar({
      ...base,
      destinatarios: { permissao: PERMISSAO_ADMIN },
    });
  }
}
