import { Injectable } from '@nestjs/common';
import { CriarNotificacaoCasoDeUso } from '../../../notificacoes/aplicacao/casos-de-uso/criar-notificacao.caso-de-uso';
import type {
  AvisoAtivacao,
  NotificadorMetaPorta,
} from '../../aplicacao/portas/notificador-meta.porta';

const GERENCIA = { permissao: 'meta:gerenciar' } as const;

/**
 * Notificações no app (spec 003) da integração com a Meta. Ativação: criador do pedido e
 * Admins (`meta:gerenciar`); a deduplicação por tipo e pedido evita duas para a mesma pessoa.
 */
@Injectable()
export class NotificadorMetaAdaptador implements NotificadorMetaPorta {
  constructor(private readonly criarNotificacao: CriarNotificacaoCasoDeUso) {}

  async reautorizacaoNecessaria(aviso: {
    organizacaoId: string;
    bmId: string;
    nomeBm: string;
    chave: string;
  }): Promise<void> {
    await this.criarNotificacao.executar({
      organizacaoId: aviso.organizacaoId,
      tipo: 'meta.reautorizacao_necessaria',
      titulo: 'Reconecte sua BM da Meta',
      mensagem: `A Meta deixou de aceitar o acesso à BM ${aviso.nomeBm}. Reconecte a BM para voltar a ativar números.`,
      link: '/integracoes/bms',
      referencia: { tipo: 'bm_meta', id: aviso.bmId },
      destinatarios: GERENCIA,
      chaveDeduplicacao: aviso.chave,
    });
  }

  async ativacaoConcluida(aviso: AvisoAtivacao): Promise<void> {
    await this.avisar('meta.ativacao_concluida', 'Número ativado na WABA', aviso);
  }

  async ativacaoFalhou(aviso: AvisoAtivacao): Promise<void> {
    await this.avisar('meta.ativacao_falhou', 'A ativação do número na WABA falhou', aviso);
  }

  private async avisar(tipo: string, titulo: string, aviso: AvisoAtivacao): Promise<void> {
    const base = {
      organizacaoId: aviso.organizacaoId,
      tipo,
      titulo,
      mensagem: aviso.mensagem,
      link: `/pedidos/${aviso.pedidoId}`,
      referencia: { tipo: 'pedido', id: aviso.pedidoId },
    };
    await this.criarNotificacao.executar({
      ...base,
      destinatarios: { usuarioIds: [aviso.usuarioId] },
    });
    await this.criarNotificacao.executar({ ...base, destinatarios: GERENCIA });
  }
}
