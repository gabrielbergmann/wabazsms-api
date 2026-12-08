import { createHash } from 'node:crypto';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { catchError, from, mergeMap, type Observable, of, switchMap } from 'rxjs';
import { IdempotenciaErros } from '../../aplicacao/idempotencia/idempotencia.erros';
import { ServicoIdempotencia } from '../../aplicacao/idempotencia/servico-idempotencia';
import { caminhoSemConsulta } from '../../infraestrutura/logs/opcoes-log';
import { obterContextoRequisicao } from '../contexto-requisicao';
import {
  CABECALHO_IDEMPOTENCIA,
  CABECALHO_REPETIDA,
  type ConfiguracaoIdempotencia,
  METADADO_IDEMPOTENTE,
} from './idempotente.decorator';
import { jsonCanonico } from './json-canonico';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Organização que escopa a chave: o parâmetro da rota quando a rota declara `escopoParametro`
 * (plataforma, spec 010), senão a organização do contexto (sessão ou chave de API).
 */
function escopoDaChave(req: Request, configuracao: ConfiguracaoIdempotencia): string {
  if (configuracao.escopoParametro !== undefined) {
    const valor = (req.params as Record<string, string | undefined> | undefined)?.[
      configuracao.escopoParametro
    ];
    if (valor === undefined || !UUID.test(valor)) throw IdempotenciaErros.escopoInvalido();
    return valor.toLowerCase();
  }
  const { organizacaoId } = obterContextoRequisicao(req);
  if (organizacaoId === undefined) throw IdempotenciaErros.semOrganizacao();
  return organizacaoId;
}

/** Interceptor global; só age em rotas com `@Idempotente()` (ADR-001.5 da spec 001). */
@Injectable()
export class InterceptorIdempotencia implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly idempotencia: ServicoIdempotencia,
  ) {}

  intercept(execucao: ExecutionContext, proximo: CallHandler): Observable<unknown> {
    const alvos = [execucao.getHandler(), execucao.getClass()];
    const configuracao = this.reflector.getAllAndOverride<ConfiguracaoIdempotencia | undefined>(
      METADADO_IDEMPOTENTE,
      alvos,
    );
    if (configuracao === undefined) return proximo.handle();

    const http = execucao.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const chave = req.get(CABECALHO_IDEMPOTENCIA);
    if (chave === undefined || chave === '') {
      if (configuracao.modo === 'OPCIONAL') return proximo.handle();
      throw IdempotenciaErros.chaveAusente();
    }
    if (!UUID.test(chave)) throw IdempotenciaErros.chaveInvalida();
    const organizacaoId = escopoDaChave(req, configuracao);

    const rota = caminhoSemConsulta(req.originalUrl);
    const hashRequisicao = createHash('sha256')
      .update(`${req.method}\n${rota}\n${jsonCanonico(req.body)}`)
      .digest('hex');
    const status =
      this.reflector.get<number | undefined>(HTTP_CODE_METADATA, execucao.getHandler()) ??
      (req.method === 'POST' ? 201 : 200);

    return from(
      this.idempotencia.iniciar({
        organizacaoId,
        chave: chave.toLowerCase(),
        metodo: req.method,
        rota,
        hashRequisicao,
      }),
    ).pipe(
      switchMap((inicio) => {
        if (inicio.tipo === 'repetir') {
          res.setHeader(CABECALHO_REPETIDA, 'true');
          return of(inicio.corpoResposta);
        }
        return proximo.handle().pipe(
          mergeMap(async (corpo: unknown) => {
            await this.idempotencia.concluir(inicio.registroId, status, corpo ?? null);
            return corpo;
          }),
          catchError(async (erro: unknown) => {
            await this.idempotencia.liberar(inicio.registroId);
            throw erro;
          }),
        );
      }),
    );
  }
}
