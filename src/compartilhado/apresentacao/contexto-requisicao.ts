import type { IncomingMessage } from 'node:http';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** Perfis da plataforma (spec 002): atributo do usuário, independente da organização. */
export type PerfilPlataformaContexto = 'SUPER_ADMIN' | 'SUPORTE';

/**
 * Quem fez a requisição (ADR-001.20 da spec 001). Preenchido pelos guards de autenticação: a
 * guarda de sessão (spec 002) grava também os dados da sessão e do usuário.
 */
export interface ContextoRequisicao {
  requestId: string;
  ip: string;
  usuarioId?: string;
  /** Organização ativa da sessão (ou a da chave de API). */
  organizacaoId?: string;
  chaveApiId?: string;
  sessaoId?: string;
  perfilPlataforma?: PerfilPlataformaContexto | null;
  segundoFatorVerificado?: boolean;
  emailConfirmado?: boolean;
  cadastroCompleto?: boolean;
  doisFatoresAtivo?: boolean;
  /** Perfil na organização ativa, gravado pela `PermissaoGuarda` (spec 003). */
  perfilOrganizacao?: 'ADMIN' | 'OPERADOR' | 'FINANCEIRO';
}

declare module 'http' {
  interface IncomingMessage {
    contexto?: ContextoRequisicao;
  }
}

/** Requisição HTTP com o `ip` que o Express calcula (considerando `trust proxy`). */
export type RequisicaoHttp = IncomingMessage & { ip?: string | undefined };

/** Lê (e cria na primeira vez) o contexto da requisição. */
export function obterContextoRequisicao(req: RequisicaoHttp): ContextoRequisicao {
  req.contexto ??= {
    requestId: idDaRequisicao(req),
    ip: req.ip ?? req.socket.remoteAddress ?? '',
  };
  return req.contexto;
}

/** Id gerado pelo pino-http (`genReqId`); vira o `rastreio` dos erros. */
export function idDaRequisicao(req: IncomingMessage): string {
  return 'id' in req && typeof req.id === 'string' ? req.id : '';
}

/** `@Contexto() contexto: ContextoRequisicao` no parâmetro do controlador. */
export const Contexto = createParamDecorator(
  (_dados: unknown, execucao: ExecutionContext): ContextoRequisicao =>
    obterContextoRequisicao(execucao.switchToHttp().getRequest<Request>()),
);
