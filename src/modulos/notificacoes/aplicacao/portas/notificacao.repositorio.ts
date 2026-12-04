import type { Notificacao } from '../../dominio/notificacao.entidade';

export const NOTIFICACAO_REPOSITORIO = Symbol('NOTIFICACAO_REPOSITORIO');

/** As do usuário na organização ativa e as da plataforma (sem organização), RF25. */
export interface EscopoNotificacoes {
  usuarioId: string;
  organizacaoId: string | null;
}

export interface FiltroNotificacoes extends EscopoNotificacoes {
  pagina: number;
  tamanho: number;
  apenasNaoLidas: boolean;
}

export interface PaginaNotificacoesRepositorio {
  itens: Notificacao[];
  total: number;
  totalNaoLidas: number;
}

export interface NotificacaoRepositorio {
  /**
   * Insere ignorando duplicata de `(usuario_id, chave_deduplicacao)`; devolve só as gravadas.
   * Participa da transação corrente, se houver.
   */
  inserirNovas(notificacoes: readonly Notificacao[]): Promise<Notificacao[]>;
  /** Mais novas primeiro. */
  listar(filtro: FiltroNotificacoes): Promise<PaginaNotificacoesRepositorio>;
  /** `false` se a notificação não existe ou é de outro usuário. Já lida: mantém a data. */
  marcarLida(usuarioId: string, id: string, agora: Date): Promise<boolean>;
  marcarTodasLidas(escopo: EscopoNotificacoes, agora: Date): Promise<number>;
  /** Apaga até `lote` notificações criadas antes de `limite`; devolve quantas apagou. */
  apagarAntigas(limite: Date, lote: number): Promise<number>;
}
