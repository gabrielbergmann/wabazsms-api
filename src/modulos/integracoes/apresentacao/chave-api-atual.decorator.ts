import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AutorChaveApi } from '../aplicacao/contratos-publicos';
import { autorDaChave } from './mapeadores';

/** `@ChaveApiAtual() autor: AutorChaveApi` nas rotas com `@AutenticacaoChaveApi()`. */
export const ChaveApiAtual = createParamDecorator(
  (_dados: unknown, execucao: ExecutionContext): AutorChaveApi =>
    autorDaChave(execucao.switchToHttp().getRequest<Request>()),
);
