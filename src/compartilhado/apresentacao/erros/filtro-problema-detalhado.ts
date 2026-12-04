import { type ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { caminhoSemConsulta } from '../../infraestrutura/logs/opcoes-log';
import { idDaRequisicao } from '../contexto-requisicao';
import { converterParaProblema, TIPO_CONTEUDO_PROBLEMA } from './problema-detalhado';

/** Filtro global: toda resposta de erro sai em Problem Details (RF07 a RF10). */
@Catch()
export class FiltroProblemaDetalhado implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(FiltroProblemaDetalhado.name);
  }

  catch(erro: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const { problema, gravidade, contextoLog } = converterParaProblema(
      erro,
      caminhoSemConsulta(req.originalUrl),
      idDaRequisicao(req),
    );

    if (gravidade === 'erro') {
      this.logger.error({ err: erro, ...contextoLog }, 'erro ao atender requisicao');
    } else if (gravidade === 'aviso') {
      this.logger.warn(contextoLog, 'requisicao recusada');
    }

    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(problema.status).type(TIPO_CONTEUDO_PROBLEMA).json(problema);
  }
}
