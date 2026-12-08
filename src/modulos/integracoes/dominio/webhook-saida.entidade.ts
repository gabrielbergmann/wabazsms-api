import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { TIPOS_EVENTO_WEBHOOK, type TipoEventoWebhook } from './tipo-evento-webhook';
import type { UrlWebhook } from './url-webhook.valor';

export const DESCRICAO_WEBHOOK_MAXIMA = 120;

/** Motivo gravado quando as falhas seguidas desativam o webhook (RF24). */
export const motivoDesativacaoPorFalhas = (falhas: number): string =>
  `Desativado depois de ${falhas} entregas seguidas sem sucesso.`;

export interface PropsWebhookSaida {
  id: string;
  organizacaoId: string;
  url: string;
  descricao: string | null;
  eventos: readonly TipoEventoWebhook[];
  /** Formato do `Cifrador` da 001; nunca sai da API (só o segredo novo, uma vez). */
  segredoCifrado: string;
  ativo: boolean;
  falhasSeguidas: number;
  desativadoMotivo: string | null;
  desativadoEm: Date | null;
  criadoPorUsuarioId: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface NovoWebhookSaida {
  id: string;
  organizacaoId: string;
  url: UrlWebhook;
  descricao: string | null;
  eventos: readonly TipoEventoWebhook[];
  segredoCifrado: string;
  criadoPorUsuarioId: string;
  agora: Date;
}

export interface AlteracaoWebhook {
  url?: UrlWebhook;
  descricao?: string | null;
  eventos?: readonly TipoEventoWebhook[];
  ativo?: boolean;
}

function validarDescricao(descricao: string | null): string | null {
  const texto = descricao?.trim() ?? '';
  if (texto.length > DESCRICAO_WEBHOOK_MAXIMA) {
    throw new ErroValidacao([
      { campo: 'descricao', mensagem: 'A descrição pode ter até 120 caracteres.' },
    ]);
  }
  return texto === '' ? null : texto;
}

function validarEventos(eventos: readonly TipoEventoWebhook[]): TipoEventoWebhook[] {
  const unicos = new Set(eventos);
  if (eventos.length === 0 || unicos.size !== eventos.length) {
    throw new ErroValidacao([
      { campo: 'eventos', mensagem: 'Escolha de 1 a 5 eventos diferentes para o webhook.' },
    ]);
  }
  // Ordem do catálogo: a resposta não depende da ordem em que o Admin marcou.
  return TIPOS_EVENTO_WEBHOOK.filter((tipo) => unicos.has(tipo));
}

/**
 * Webhook de saída da organização (spec 009, RF17 a RF26): URL validada, eventos assinados,
 * segredo cifrado, situação e contagem de entregas que terminaram `FALHOU` em sequência.
 */
export class WebhookSaida {
  private constructor(private props: PropsWebhookSaida) {}

  static criar(novo: NovoWebhookSaida): WebhookSaida {
    return new WebhookSaida({
      id: novo.id,
      organizacaoId: novo.organizacaoId,
      url: novo.url.valor,
      descricao: validarDescricao(novo.descricao),
      eventos: validarEventos(novo.eventos),
      segredoCifrado: novo.segredoCifrado,
      ativo: true,
      falhasSeguidas: 0,
      desativadoMotivo: null,
      desativadoEm: null,
      criadoPorUsuarioId: novo.criadoPorUsuarioId,
      criadoEm: novo.agora,
      atualizadoEm: novo.agora,
    });
  }

  static restaurar(props: PropsWebhookSaida): WebhookSaida {
    return new WebhookSaida({ ...props, eventos: [...props.eventos] });
  }

  get id(): string {
    return this.props.id;
  }

  get organizacaoId(): string {
    return this.props.organizacaoId;
  }

  get url(): string {
    return this.props.url;
  }

  get segredoCifrado(): string {
    return this.props.segredoCifrado;
  }

  get ativo(): boolean {
    return this.props.ativo;
  }

  get falhasSeguidas(): number {
    return this.props.falhasSeguidas;
  }

  inscritoEm(tipo: TipoEventoWebhook): boolean {
    return this.props.ativo && this.props.eventos.includes(tipo);
  }

  /** PATCH (RF19): reativar zera as falhas seguidas e apaga o motivo da desativação. */
  alterar(alteracao: AlteracaoWebhook, agora: Date): void {
    if (alteracao.url !== undefined) this.props.url = alteracao.url.valor;
    if (alteracao.descricao !== undefined) {
      this.props.descricao = validarDescricao(alteracao.descricao);
    }
    if (alteracao.eventos !== undefined) this.props.eventos = validarEventos(alteracao.eventos);
    if (alteracao.ativo === true && !this.props.ativo) {
      this.props.ativo = true;
      this.props.falhasSeguidas = 0;
      this.props.desativadoMotivo = null;
      this.props.desativadoEm = null;
    } else if (alteracao.ativo === false && this.props.ativo) {
      this.props.ativo = false;
      this.props.desativadoMotivo = null;
      this.props.desativadoEm = agora;
    }
    this.props.atualizadoEm = agora;
  }

  trocarSegredo(segredoCifrado: string, agora: Date): void {
    this.props.segredoCifrado = segredoCifrado;
    this.props.atualizadoEm = agora;
  }

  /** Entrega entregue: zera a contagem (RF24). Devolve se mudou algo. */
  registrarEntregaComSucesso(agora: Date): boolean {
    if (this.props.falhasSeguidas === 0) return false;
    this.props.falhasSeguidas = 0;
    this.props.atualizadoEm = agora;
    return true;
  }

  /**
   * Entrega terminou `FALHOU`: soma uma falha e, ao chegar no limite, desativa com o motivo
   * (RF24). Devolve `true` só na transição de ativo para inativo.
   */
  registrarEntregaFalha(limite: number, agora: Date): boolean {
    this.props.falhasSeguidas += 1;
    this.props.atualizadoEm = agora;
    if (!this.props.ativo || this.props.falhasSeguidas < limite) return false;
    this.props.ativo = false;
    this.props.desativadoMotivo = motivoDesativacaoPorFalhas(this.props.falhasSeguidas);
    this.props.desativadoEm = agora;
    return true;
  }

  paraProps(): PropsWebhookSaida {
    return { ...this.props, eventos: [...this.props.eventos] };
  }
}
