import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  type ContextoRequisicao,
  obterContextoRequisicao,
  type RequisicaoHttp,
} from './contexto-requisicao';

/** Tudo do contexto, menos o que a própria requisição define (id e IP). */
export type IdentidadeAutenticada = Omit<ContextoRequisicao, 'requestId' | 'ip'>;

/**
 * Ponto único para os guards de sessão (spec 002) e de chave de API registrarem quem é o
 * autor da requisição: grava no contexto e acrescenta os ids a todas as linhas de log.
 */
@Injectable()
export class IdentidadeRequisicao {
  constructor(private readonly logger: PinoLogger) {}

  definir(req: RequisicaoHttp, identidade: IdentidadeAutenticada): void {
    const contexto = obterContextoRequisicao(req);
    Object.assign(contexto, identidade);
    // Só os ids vão para as linhas de log (RNF-10): o resto do contexto fica na requisição.
    const { usuarioId, organizacaoId, chaveApiId } = identidade;
    this.logger.assign({
      ...(usuarioId === undefined ? {} : { usuarioId }),
      ...(organizacaoId === undefined ? {} : { organizacaoId }),
      ...(chaveApiId === undefined ? {} : { chaveApiId }),
    });
  }
}
