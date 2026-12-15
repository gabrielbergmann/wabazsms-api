import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { from, type Observable, switchMap } from 'rxjs';
import {
  LIMITADOR_REQUISICOES,
  type LimitadorRequisicoes,
} from '../../aplicacao/limitador-requisicoes.porta';
import { ErroDominio } from '../../dominio/erro-dominio';
import type { Ambiente } from '../../infraestrutura/config/ambiente.esquema';
import { type ContextoRequisicao, obterContextoRequisicao } from '../contexto-requisicao';
import { METADADO_LIMITE, type PoliticaLimite } from './limitar-requisicoes.decorator';

/** Janela das políticas do DP-22: um minuto. */
export const JANELA_LIMITE_SEGUNDOS = 60;

const POR_ORGANIZACAO: ReadonlySet<PoliticaLimite> = new Set([
  'financeiro',
  'meta',
  'landingImagens',
]);

function identificador(politica: PoliticaLimite, contexto: ContextoRequisicao): string {
  if (POR_ORGANIZACAO.has(politica) && contexto.organizacaoId !== undefined) {
    return contexto.organizacaoId;
  }
  if (politica === 'apiPublica' && contexto.chaveApiId !== undefined) {
    return contexto.chaveApiId;
  }
  if (politica === 'plataforma' && contexto.usuarioId !== undefined) {
    return `usuario:${contexto.usuarioId}`;
  }
  if (politica === 'extensao' && contexto.sessaoId !== undefined) {
    return `sessao:${contexto.sessaoId}`;
  }
  return `ip:${contexto.ip}`;
}

/** Interceptor global de limite (ADR-001.9 da spec 001); roda depois dos guards. */
@Injectable()
export class InterceptorLimiteRequisicoes implements NestInterceptor {
  private readonly limites: Record<PoliticaLimite, number>;

  constructor(
    private readonly reflector: Reflector,
    @Inject(LIMITADOR_REQUISICOES) private readonly limitador: LimitadorRequisicoes,
    config: ConfigService<Ambiente, true>,
  ) {
    this.limites = {
      autenticacao: config.get('LIMITE_AUTENTICACAO_POR_MINUTO', { infer: true }),
      financeiro: config.get('LIMITE_FINANCEIRO_POR_MINUTO', { infer: true }),
      apiPublica: config.get('LIMITE_API_PUBLICA_POR_MINUTO', { infer: true }),
      meta: config.get('LIMITE_META_POR_MINUTO', { infer: true }),
      landingImagens: config.get('LIMITE_LANDING_IMAGENS_POR_MINUTO', { infer: true }),
      landingPublica: config.get('LIMITE_LANDING_PUBLICA_POR_MINUTO', { infer: true }),
      plataforma: config.get('LIMITE_PLATAFORMA_POR_MINUTO', { infer: true }),
      extensao: config.get('LIMITE_EXTENSAO_POR_MINUTO', { infer: true }),
    };
  }

  intercept(execucao: ExecutionContext, proximo: CallHandler): Observable<unknown> {
    const politica = this.reflector.getAllAndOverride<PoliticaLimite | undefined>(METADADO_LIMITE, [
      execucao.getHandler(),
      execucao.getClass(),
    ]);
    if (politica === undefined) return proximo.handle();

    const http = execucao.switchToHttp();
    const contexto = obterContextoRequisicao(http.getRequest<Request>());
    const res = http.getResponse<Response>();
    const chave = `${politica}:${identificador(politica, contexto)}`;

    return from(
      this.limitador.consumir(chave, this.limites[politica], JANELA_LIMITE_SEGUNDOS),
    ).pipe(
      switchMap((resultado) => {
        if (!resultado.permitido) {
          res.setHeader('Retry-After', String(resultado.reiniciaEmSegundos));
          throw new ErroDominio({
            codigo: 'LIMITE_REQUISICOES_EXCEDIDO',
            tipo: 'LIMITE_EXCEDIDO',
            mensagemUsuario: `Muitas tentativas em pouco tempo. Aguarde ${resultado.reiniciaEmSegundos} segundos e tente de novo.`,
            contexto: { politica },
          });
        }
        return proximo.handle();
      }),
    );
  }
}
