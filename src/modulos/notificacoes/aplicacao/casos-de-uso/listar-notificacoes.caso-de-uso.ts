import { Inject, Injectable } from '@nestjs/common';
import {
  NOTIFICACAO_REPOSITORIO,
  type FiltroNotificacoes,
  type NotificacaoRepositorio,
} from '../portas/notificacao.repositorio';
import { type NotificacaoVisao, paraVisao } from './notificacao-visao';

export interface PaginaNotificacoes {
  itens: NotificacaoVisao[];
  total: number;
  pagina: number;
  tamanho: number;
  totalNaoLidas: number;
}

/** Notificações do usuário na organização ativa e as da plataforma (RF25). */
@Injectable()
export class ListarNotificacoesCasoDeUso {
  constructor(
    @Inject(NOTIFICACAO_REPOSITORIO) private readonly notificacoes: NotificacaoRepositorio,
  ) {}

  async executar(filtro: FiltroNotificacoes): Promise<PaginaNotificacoes> {
    const { itens, total, totalNaoLidas } = await this.notificacoes.listar(filtro);
    return {
      itens: itens.map(paraVisao),
      total,
      pagina: filtro.pagina,
      tamanho: filtro.tamanho,
      totalNaoLidas,
    };
  }
}
