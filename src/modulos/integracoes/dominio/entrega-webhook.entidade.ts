import { IntegracoesErros } from './integracoes.erros';
import type { TipoEventoEntrega } from './tipo-evento-webhook';

export const STATUS_ENTREGA_WEBHOOK = ['PENDENTE', 'ENTREGUE', 'FALHOU'] as const;
export type StatusEntregaWebhook = (typeof STATUS_ENTREGA_WEBHOOK)[number];

/** Erro resumido de uma tentativa: no máximo 300 caracteres, nunca o corpo da resposta. */
export const ERRO_TENTATIVA_MAXIMO = 300;

export const resumirErro = (erro: string): string =>
  erro.length <= ERRO_TENTATIVA_MAXIMO ? erro : `${erro.slice(0, ERRO_TENTATIVA_MAXIMO - 1)}…`;

/** Só 2xx conta como entregue (RF22); redirecionamento não é seguido. */
export const ehRespostaDeSucesso = (statusHttp: number | null): boolean =>
  statusHttp !== null && statusHttp >= 200 && statusHttp <= 299;

/** Resultado de um envio pela porta `ClienteHttpWebhook`. */
export interface ResultadoEnvioWebhook {
  statusHttp: number | null;
  duracaoMs: number;
  /** Motivo resumido da falha; `null` só com 2xx. */
  erro: string | null;
}

export interface TentativaEntregaWebhook {
  id: string;
  entregaId: string;
  numero: number;
  statusHttp: number | null;
  duracaoMs: number;
  erro: string | null;
  iniciadaEm: Date;
}

export interface PropsEntregaWebhook {
  id: string;
  organizacaoId: string;
  webhookId: string;
  /** UUID v7 do evento, o mesmo em todos os webhooks, tentativas e reenvios (RNF04). */
  eventoId: string;
  /** `<nome do evento>:<id do recurso>:<ocorridoEm ISO>`: único por webhook (RF20). */
  eventoOrigem: string;
  tipoEvento: TipoEventoEntrega;
  /** Texto exato enviado e assinado (ADR-007). */
  corpo: string;
  status: StatusEntregaWebhook;
  tentativas: number;
  reenvios: number;
  ultimoStatusHttp: number | null;
  ultimoErro: string | null;
  entregueEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NovaEntregaWebhook {
  id: string;
  organizacaoId: string;
  webhookId: string;
  eventoId: string;
  eventoOrigem: string;
  tipoEvento: TipoEventoEntrega;
  corpo: string;
  agora: Date;
}

/** Fato que encerra uma tentativa, para o caso de uso decidir o próximo passo. */
export type DesfechoTentativa = 'ENTREGUE' | 'REPETIR' | 'FALHOU';

/**
 * Entrega de um evento para um webhook (spec 009, RF20 a RF26): `PENDENTE` enquanto há
 * tentativa no ciclo, `ENTREGUE` no primeiro 2xx, `FALHOU` depois da última tentativa (ou com
 * o webhook inativo). Reenviar começa um ciclo novo na mesma entrega (RF25).
 */
export class EntregaWebhook {
  private constructor(private props: PropsEntregaWebhook) {}

  static criar(nova: NovaEntregaWebhook): EntregaWebhook {
    return new EntregaWebhook({
      id: nova.id,
      organizacaoId: nova.organizacaoId,
      webhookId: nova.webhookId,
      eventoId: nova.eventoId,
      eventoOrigem: nova.eventoOrigem,
      tipoEvento: nova.tipoEvento,
      corpo: nova.corpo,
      status: 'PENDENTE',
      tentativas: 0,
      reenvios: 0,
      ultimoStatusHttp: null,
      ultimoErro: null,
      entregueEm: null,
      criadoEm: nova.agora,
      atualizadoEm: nova.agora,
    });
  }

  static restaurar(props: PropsEntregaWebhook): EntregaWebhook {
    return new EntregaWebhook({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get organizacaoId(): string {
    return this.props.organizacaoId;
  }

  get webhookId(): string {
    return this.props.webhookId;
  }

  get eventoId(): string {
    return this.props.eventoId;
  }

  get eventoOrigem(): string {
    return this.props.eventoOrigem;
  }

  get tipoEvento(): TipoEventoEntrega {
    return this.props.tipoEvento;
  }

  get corpo(): string {
    return this.props.corpo;
  }

  get status(): StatusEntregaWebhook {
    return this.props.status;
  }

  get reenvios(): number {
    return this.props.reenvios;
  }

  estaPendente(): boolean {
    return this.props.status === 'PENDENTE';
  }

  /** Número da próxima tentativa (conta também as dos reenvios). */
  proximaTentativa(): number {
    return this.props.tentativas + 1;
  }

  /**
   * Registra o resultado de uma tentativa (RF22, RF23) e devolve a tentativa a gravar e o
   * desfecho. `ultimaDoCiclo`: sem sucesso, a entrega termina `FALHOU`.
   */
  registrarTentativa(dados: {
    tentativaId: string;
    resultado: ResultadoEnvioWebhook;
    iniciadaEm: Date;
    ultimaDoCiclo: boolean;
    agora: Date;
  }): { tentativa: TentativaEntregaWebhook; desfecho: DesfechoTentativa } {
    const { resultado, agora } = dados;
    const sucesso = ehRespostaDeSucesso(resultado.statusHttp);
    const erro = sucesso ? null : resumirErro(resultado.erro ?? 'resposta sem sucesso');
    const tentativa: TentativaEntregaWebhook = {
      id: dados.tentativaId,
      entregaId: this.props.id,
      numero: this.proximaTentativa(),
      statusHttp: resultado.statusHttp,
      duracaoMs: Math.max(0, Math.round(resultado.duracaoMs)),
      erro,
      iniciadaEm: dados.iniciadaEm,
    };
    this.props.tentativas = tentativa.numero;
    this.props.ultimoStatusHttp = resultado.statusHttp;
    this.props.ultimoErro = erro;
    this.props.atualizadoEm = agora;
    if (sucesso) {
      this.props.status = 'ENTREGUE';
      this.props.entregueEm = agora;
      return { tentativa, desfecho: 'ENTREGUE' };
    }
    if (dados.ultimaDoCiclo) {
      this.props.status = 'FALHOU';
      return { tentativa, desfecho: 'FALHOU' };
    }
    return { tentativa, desfecho: 'REPETIR' };
  }

  /** Encerra sem enviar (webhook inativo ou removido, RF23 passo 3 do design). */
  falharSemEnviar(motivo: string, agora: Date): void {
    this.props.status = 'FALHOU';
    this.props.ultimoErro = resumirErro(motivo);
    this.props.atualizadoEm = agora;
  }

  /** RF25: volta a `PENDENTE` com o mesmo evento e corpo; devolve o número do reenvio. */
  reenviar(agora: Date): number {
    if (this.estaPendente()) throw IntegracoesErros.entregaEmAndamento();
    this.props.status = 'PENDENTE';
    this.props.reenvios += 1;
    this.props.entregueEm = null;
    this.props.atualizadoEm = agora;
    return this.props.reenvios;
  }

  paraProps(): PropsEntregaWebhook {
    return { ...this.props };
  }
}
