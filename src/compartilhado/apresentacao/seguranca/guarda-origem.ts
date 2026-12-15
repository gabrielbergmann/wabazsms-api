import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ErroDominio } from '../../dominio/erro-dominio';
import type { Ambiente } from '../../infraestrutura/config/ambiente.esquema';
import { METADADO_POLITICA_ACESSO, type PoliticaAcesso } from '../acesso/politica-acesso.decorator';

/** Cookie de sessão do contrato API↔app (a sessão em si é da spec 002). */
export const COOKIE_SESSAO = 'wabazsms_sessao';

const METODOS_QUE_ALTERAM = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function origemDe(url: string | undefined): string | null {
  if (url === undefined || url === '') return null;
  return URL.canParse(url) ? new URL(url).origin : null;
}

/**
 * CSRF (RF23; ADR-001.10 da spec 001): com cookie de sessão, método que altera estado só passa
 * se `Origin` (ou a origem do `Referer`) for a `APP_URL`. Sem cookie, não interfere. Rotas da
 * API pública (`CHAVE_API`, spec 009) ignoram o cookie (RF12): não há sessão para forjar, e a
 * guarda da chave responde `API_CHAVE_AUSENTE` a quem só manda o cookie. O mesmo vale para as
 * rotas da extensão (`EXTENSAO`, spec 012), que só aceitam o Bearer próprio.
 */
@Injectable()
export class GuardaOrigem implements CanActivate {
  private readonly origemPermitida: string;

  constructor(
    config: ConfigService<Ambiente, true>,
    private readonly reflector: Reflector,
  ) {
    this.origemPermitida = new URL(config.get('APP_URL', { infer: true })).origin;
  }

  canActivate(execucao: ExecutionContext): boolean {
    if (execucao.getType() !== 'http') return true;
    const politica = this.reflector.getAllAndOverride<PoliticaAcesso | undefined>(
      METADADO_POLITICA_ACESSO,
      [execucao.getHandler(), execucao.getClass()],
    );
    if (politica === 'CHAVE_API' || politica === 'EXTENSAO') return true;
    const req = execucao.switchToHttp().getRequest<Request>();
    if (!METODOS_QUE_ALTERAM.has(req.method)) return true;

    // `req.cookies` vem do cookie-parser, registrado em configurarAplicacao.
    const cookies: Record<string, unknown> = req.cookies;
    if (cookies[COOKIE_SESSAO] === undefined) return true;

    const origem = origemDe(req.get('origin')) ?? origemDe(req.get('referer'));
    if (origem === this.origemPermitida) return true;

    throw new ErroDominio({
      codigo: 'SEGURANCA_ORIGEM_NAO_PERMITIDA',
      tipo: 'PROIBIDO',
      mensagemUsuario:
        'Esta ação só pode ser feita pelo painel do WabazSMS. Recarregue a página e tente de novo.',
      contexto: { origem },
    });
  }
}
