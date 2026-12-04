/** Notificação mal formada: erro de programação de quem chama (vira 500, nunca 400). */
export class ErroNotificacaoInvalida extends Error {
  override readonly name = 'ErroNotificacaoInvalida';
}

export const TITULO_MAXIMO = 120;
export const MENSAGEM_MAXIMA = 500;
const FORMATO_TIPO = /^[a-z]+\.[a-z_]+$/;
/** Caminho relativo do app: começa com `/`, não com `//` nem `/\`, sem espaços. */
const FORMATO_LINK = /^\/(?![/\\])[^\s\\]*$/;

export interface Referencia {
  tipo: string;
  id: string;
}

export interface PropsNotificacao {
  id: string;
  usuarioId: string;
  organizacaoId: string | null;
  tipo: string;
  titulo: string;
  mensagem: string;
  link: string | null;
  referenciaTipo: string;
  referenciaId: string;
  chaveDeduplicacao: string;
  lidaEm: Date | null;
  criadoEm: Date;
}

export interface NovaNotificacao {
  id: string;
  usuarioId: string;
  organizacaoId: string | null;
  tipo: string;
  titulo: string;
  mensagem: string;
  link?: string;
  referencia: Referencia;
  chaveDeduplicacao?: string;
  agora: Date;
}

/** Chave padrão de deduplicação (spec 003): `<tipo>:<referencia.tipo>:<referencia.id>`. */
export const chavePadrao = (tipo: string, referencia: Referencia): string =>
  `${tipo}:${referencia.tipo}:${referencia.id}`;

function validar(nova: NovaNotificacao): void {
  if (!FORMATO_TIPO.test(nova.tipo)) {
    throw new ErroNotificacaoInvalida('tipo deve seguir <modulo>.<evento> em minúsculas');
  }
  const titulo = nova.titulo.trim();
  if (titulo === '' || titulo.length > TITULO_MAXIMO) {
    throw new ErroNotificacaoInvalida(`título vazio ou com mais de ${TITULO_MAXIMO} caracteres`);
  }
  const mensagem = nova.mensagem.trim();
  if (mensagem === '' || mensagem.length > MENSAGEM_MAXIMA) {
    throw new ErroNotificacaoInvalida(
      `mensagem vazia ou com mais de ${MENSAGEM_MAXIMA} caracteres`,
    );
  }
  if (nova.link !== undefined && !FORMATO_LINK.test(nova.link)) {
    throw new ErroNotificacaoInvalida('link deve ser caminho relativo do app (começa com /)');
  }
  if (nova.referencia.tipo === '' || nova.referencia.id === '') {
    throw new ErroNotificacaoInvalida('referência sem tipo ou id');
  }
}

/**
 * Notificação no app para um usuário (RF24 da spec 003). Sem organização = notificação da
 * plataforma. Título e mensagem nunca levam código, PIN, token ou documento completo (RF28):
 * quem cria é responsável pelo texto.
 */
export class Notificacao {
  private constructor(private readonly props: PropsNotificacao) {}

  static criar(nova: NovaNotificacao): Notificacao {
    validar(nova);
    return new Notificacao({
      id: nova.id,
      usuarioId: nova.usuarioId,
      organizacaoId: nova.organizacaoId,
      tipo: nova.tipo,
      titulo: nova.titulo.trim(),
      mensagem: nova.mensagem.trim(),
      link: nova.link ?? null,
      referenciaTipo: nova.referencia.tipo,
      referenciaId: nova.referencia.id,
      chaveDeduplicacao: nova.chaveDeduplicacao ?? chavePadrao(nova.tipo, nova.referencia),
      lidaEm: null,
      criadoEm: nova.agora,
    });
  }

  static reconstituir(props: PropsNotificacao): Notificacao {
    return new Notificacao({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get usuarioId(): string {
    return this.props.usuarioId;
  }
  get organizacaoId(): string | null {
    return this.props.organizacaoId;
  }

  paraProps(): Readonly<PropsNotificacao> {
    return { ...this.props };
  }
}
