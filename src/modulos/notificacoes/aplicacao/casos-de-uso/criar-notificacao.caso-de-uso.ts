import { Inject, Injectable } from '@nestjs/common';
import { GERADOR_ID, type GeradorId } from '../../../../compartilhado/aplicacao/gerador-id.porta';
import {
  GERENCIADOR_TRANSACAO,
  type GerenciadorTransacao,
} from '../../../../compartilhado/aplicacao/gerenciador-transacao.porta';
import { RELOGIO, type Relogio } from '../../../../compartilhado/aplicacao/relogio.porta';
import {
  PUBLICADOR_TEMPO_REAL,
  type PublicadorTempoReal,
} from '../../../../compartilhado/aplicacao/tempo-real.porta';
import type { PermissaoOrganizacao } from '../../../../compartilhado/dominio/permissoes';
import {
  ErroNotificacaoInvalida,
  Notificacao,
  type Referencia,
} from '../../dominio/notificacao.entidade';
import { DESTINATARIOS_PORTA, type DestinatariosPorta } from '../portas/destinatarios.porta';
import {
  NOTIFICACAO_REPOSITORIO,
  type NotificacaoRepositorio,
} from '../portas/notificacao.repositorio';

export type DestinatariosNotificacao =
  | { usuarioIds: readonly string[] }
  | { permissao: PermissaoOrganizacao }
  | { perfilPlataforma: 'SUPER_ADMIN' | 'SUPORTE' };

export interface EntradaCriarNotificacao {
  /** `null` = notificação da plataforma (não vai pelo SSE, ADR-007). */
  organizacaoId: string | null;
  /** `<modulo>.<evento>` em minúsculas (ex.: `pedido.codigo_recebido`). */
  tipo: string;
  titulo: string;
  mensagem: string;
  /** Caminho relativo do app, começando com `/`. */
  link?: string;
  referencia: Referencia;
  destinatarios: DestinatariosNotificacao;
  /** Padrão `<tipo>:<referencia.tipo>:<referencia.id>`. */
  chaveDeduplicacao?: string;
}

/**
 * Cria uma notificação por destinatário ativo, ignorando duplicatas (RF24, fluxo 7 da spec
 * 003). Exportado para os outros módulos; participa da transação de quem chama. Depois do
 * commit publica `notificacao.criada` `{ id, usuarioId }` no canal da organização.
 */
@Injectable()
export class CriarNotificacaoCasoDeUso {
  constructor(
    @Inject(NOTIFICACAO_REPOSITORIO) private readonly notificacoes: NotificacaoRepositorio,
    @Inject(DESTINATARIOS_PORTA) private readonly destinatarios: DestinatariosPorta,
    @Inject(GERENCIADOR_TRANSACAO) private readonly transacao: GerenciadorTransacao,
    @Inject(PUBLICADOR_TEMPO_REAL) private readonly tempoReal: PublicadorTempoReal,
    @Inject(GERADOR_ID) private readonly geradorId: GeradorId,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  executar(entrada: EntradaCriarNotificacao): Promise<{ criadas: number }> {
    return this.transacao.emTransacao(async () => {
      const usuarioIds = [...new Set(await this.resolver(entrada))];
      const agora = this.relogio.agora();
      const novas = usuarioIds.map((usuarioId) =>
        Notificacao.criar({
          id: this.geradorId.gerar(),
          usuarioId,
          organizacaoId: entrada.organizacaoId,
          tipo: entrada.tipo,
          titulo: entrada.titulo,
          mensagem: entrada.mensagem,
          ...(entrada.link === undefined ? {} : { link: entrada.link }),
          referencia: entrada.referencia,
          ...(entrada.chaveDeduplicacao === undefined
            ? {}
            : { chaveDeduplicacao: entrada.chaveDeduplicacao }),
          agora,
        }),
      );
      if (novas.length === 0) return { criadas: 0 };
      const gravadas = await this.notificacoes.inserirNovas(novas);
      const organizacaoId = entrada.organizacaoId;
      if (organizacaoId !== null && gravadas.length > 0) {
        this.transacao.aposConfirmar(async () => {
          for (const notificacao of gravadas) {
            await this.tempoReal.publicar(organizacaoId, {
              tipo: 'notificacao.criada',
              dados: { id: notificacao.id, usuarioId: notificacao.usuarioId },
            });
          }
        });
      }
      return { criadas: gravadas.length };
    });
  }

  private resolver(entrada: EntradaCriarNotificacao): Promise<string[]> {
    const { destinatarios, organizacaoId } = entrada;
    if ('perfilPlataforma' in destinatarios) {
      return this.destinatarios.comPerfilPlataforma(destinatarios.perfilPlataforma);
    }
    if ('permissao' in destinatarios) {
      if (organizacaoId === null) {
        throw new ErroNotificacaoInvalida('destinatário por permissão exige organização');
      }
      return this.destinatarios.comPermissao(organizacaoId, destinatarios.permissao);
    }
    if (destinatarios.usuarioIds.length === 0) return Promise.resolve([]);
    return organizacaoId === null
      ? this.destinatarios.usuariosAtivos(destinatarios.usuarioIds)
      : this.destinatarios.membrosAtivos(organizacaoId, destinatarios.usuarioIds);
  }
}
