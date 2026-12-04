import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { METADADO_PERMISSOES } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { obterContextoRequisicao } from '../../../compartilhado/apresentacao/contexto-requisicao';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import type { Permissao } from '../../../compartilhado/dominio/permissoes';
import { AvaliarPermissaoCasoDeUso } from '../aplicacao/casos-de-uso/avaliar-permissao.caso-de-uso';

const naoAutenticado = (): ErroDominio =>
  new ErroDominio({
    codigo: 'IDENTIDADE_NAO_AUTENTICADO',
    tipo: 'NAO_AUTENTICADO',
    mensagemUsuario: 'Sua sessão terminou. Entre de novo para continuar.',
  });

/**
 * Guarda global de permissão (spec 003, fluxo 1). Roda depois da `SessaoGuarda` (ordem dos
 * módulos no `AppModulo`): sem `@ExigePermissao()` passa; com ela, decide pelo catálogo e grava
 * o perfil na organização no contexto. Falha fechada se a sessão não foi validada antes.
 */
@Injectable()
export class PermissaoGuarda implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly avaliarPermissao: AvaliarPermissaoCasoDeUso,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PermissaoGuarda.name);
  }

  async canActivate(execucao: ExecutionContext): Promise<boolean> {
    if (execucao.getType() !== 'http') return true;
    const permissoes = this.reflector.getAllAndOverride<
      readonly [Permissao, ...Permissao[]] | undefined
    >(METADADO_PERMISSOES, [execucao.getHandler(), execucao.getClass()]);
    if (permissoes === undefined) return true;

    const req = execucao.switchToHttp().getRequest<Request>();
    const contexto = obterContextoRequisicao(req);
    if (contexto.usuarioId === undefined || contexto.sessaoId === undefined) {
      throw naoAutenticado();
    }
    try {
      const { perfilOrganizacao } = await this.avaliarPermissao.executar({
        permissoes,
        usuarioId: contexto.usuarioId,
        organizacaoId: contexto.organizacaoId ?? null,
        perfilPlataforma: contexto.perfilPlataforma ?? null,
        doisFatoresAtivo: contexto.doisFatoresAtivo ?? false,
        segundoFatorVerificado: contexto.segundoFatorVerificado ?? false,
      });
      if (perfilOrganizacao !== null) contexto.perfilOrganizacao = perfilOrganizacao;
      return true;
    } catch (erro) {
      if (erro instanceof ErroDominio) {
        // Sem dados pessoais: rota, permissões e o código da recusa.
        this.logger.warn(
          { rota: `${req.method} ${req.path}`, permissoes, motivo: erro.codigo },
          'acesso recusado pela permissao',
        );
      }
      throw erro;
    }
  }
}
