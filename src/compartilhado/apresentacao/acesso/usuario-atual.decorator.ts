import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ErroDominio } from '../../dominio/erro-dominio';
import { obterContextoRequisicao, type PerfilPlataformaContexto } from '../contexto-requisicao';

/** Usuário autenticado pela sessão, como a guarda de sessão gravou no contexto. */
export interface UsuarioAutenticado {
  usuarioId: string;
  sessaoId: string;
  organizacaoId: string | null;
  perfilPlataforma: PerfilPlataformaContexto | null;
  segundoFatorVerificado: boolean;
  emailConfirmado: boolean;
  cadastroCompleto: boolean;
  doisFatoresAtivo: boolean;
  ip: string;
  requestId: string;
}

const naoAutenticado = (): ErroDominio =>
  new ErroDominio({
    codigo: 'IDENTIDADE_NAO_AUTENTICADO',
    tipo: 'NAO_AUTENTICADO',
    mensagemUsuario: 'Sua sessão terminou. Entre de novo para continuar.',
  });

/** Lê o usuário da sessão; falha fechada se a rota não passou pela guarda de sessão. */
export function usuarioDaRequisicao(req: Request): UsuarioAutenticado {
  const contexto = obterContextoRequisicao(req);
  if (contexto.usuarioId === undefined || contexto.sessaoId === undefined) {
    throw naoAutenticado();
  }
  return {
    usuarioId: contexto.usuarioId,
    sessaoId: contexto.sessaoId,
    organizacaoId: contexto.organizacaoId ?? null,
    perfilPlataforma: contexto.perfilPlataforma ?? null,
    segundoFatorVerificado: contexto.segundoFatorVerificado ?? false,
    emailConfirmado: contexto.emailConfirmado ?? false,
    cadastroCompleto: contexto.cadastroCompleto ?? false,
    doisFatoresAtivo: contexto.doisFatoresAtivo ?? false,
    ip: contexto.ip,
    requestId: contexto.requestId,
  };
}

/** `@UsuarioAtual() usuario: UsuarioAutenticado` no parâmetro do controlador. */
export const UsuarioAtual = createParamDecorator(
  (_dados: unknown, execucao: ExecutionContext): UsuarioAutenticado =>
    usuarioDaRequisicao(execucao.switchToHttp().getRequest<Request>()),
);
