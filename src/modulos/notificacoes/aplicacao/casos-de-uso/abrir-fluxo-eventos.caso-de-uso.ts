import { Inject, Injectable } from '@nestjs/common';
import { catchError, concatMap, filter, from, interval, map, merge, Observable, of } from 'rxjs';
import {
  ASSINANTE_TEMPO_REAL,
  type AssinanteTempoReal,
  type EventoTempoReal,
} from '../../../../compartilhado/aplicacao/tempo-real.porta';
import { OPCOES_NOTIFICACOES, type OpcoesNotificacoes } from '../opcoes-notificacoes';
import {
  type SituacaoFluxo,
  VALIDADOR_SESSAO,
  type ValidadorSessaoPorta,
} from '../portas/validador-sessao.porta';

/** Mensagem do fluxo SSE: `id` só nos eventos do hub. */
export interface MensagemFluxo {
  id?: string;
  tipo: string;
  dados: Record<string, unknown>;
}

type Batimento = SituacaoFluxo | 'FALHA';

/** RF30: evento com `dados.usuarioId` só vai para a conexão desse usuário. */
const ehParaUsuario =
  (usuarioId: string) =>
  (evento: EventoTempoReal): boolean => {
    const destino = evento.dados['usuarioId'];
    return typeof destino !== 'string' || destino === usuarioId;
  };

/**
 * Fluxo SSE da organização ativa (RF29 a RF31, fluxo 8 da spec 003): eventos do hub filtrados
 * pelo usuário e, a cada batimento, revalidação da sessão, do membro e da organização ativa.
 * Falhou a revalidação: `sessao.encerrada { motivo }` e fim. Cancelar a inscrição libera o hub.
 */
@Injectable()
export class AbrirFluxoEventosCasoDeUso {
  constructor(
    @Inject(ASSINANTE_TEMPO_REAL) private readonly assinante: AssinanteTempoReal,
    @Inject(VALIDADOR_SESSAO) private readonly validador: ValidadorSessaoPorta,
    @Inject(OPCOES_NOTIFICACOES) private readonly opcoes: OpcoesNotificacoes,
  ) {}

  executar(entrada: {
    usuarioId: string;
    organizacaoId: string;
    tokenSessao: string;
  }): Observable<MensagemFluxo> {
    const eventos = this.assinante.assinar(entrada.organizacaoId).pipe(
      filter(ehParaUsuario(entrada.usuarioId)),
      map((evento): MensagemFluxo => ({ id: evento.id, tipo: evento.tipo, dados: evento.dados })),
    );
    const batimentos = interval(this.opcoes.sseBatimentoSegundos * 1000).pipe(
      concatMap(() =>
        from(this.validador.situacao(entrada)).pipe(catchError(() => of<Batimento>('FALHA'))),
      ),
    );
    return new Observable<MensagemFluxo>((cliente) => {
      const inscricao = merge(
        eventos.pipe(map((mensagem) => ({ mensagem }))),
        batimentos.pipe(map((situacao: Batimento) => ({ situacao }))),
      ).subscribe({
        next: (item) => {
          if ('mensagem' in item) {
            cliente.next(item.mensagem);
            return;
          }
          if (item.situacao === 'VALIDA') {
            cliente.next({ tipo: 'ping', dados: {} });
            return;
          }
          // Falha inesperada (Redis, banco) fecha sem motivo: o EventSource reconecta.
          if (item.situacao !== 'FALHA') {
            cliente.next({ tipo: 'sessao.encerrada', dados: { motivo: item.situacao } });
          }
          cliente.complete();
        },
        error: (erro: unknown) => {
          cliente.error(erro);
        },
      });
      return () => {
        inscricao.unsubscribe();
      };
    });
  }
}
