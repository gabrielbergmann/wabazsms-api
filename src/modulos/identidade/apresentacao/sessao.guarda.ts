import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import {
  METADADO_EXIGE_CONTA_VERIFICADA,
  METADADO_POLITICA_ACESSO,
  type PoliticaAcesso,
} from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import { IdentidadeRequisicao } from '../../../compartilhado/apresentacao/identidade-requisicao';
import { COOKIE_SESSAO } from '../../../compartilhado/apresentacao/seguranca/guarda-origem';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { ValidarSessaoCasoDeUso } from '../aplicacao/casos-de-uso/validar-sessao.caso-de-uso';
import { IdentidadeErros } from '../dominio/identidade.erros';
import { CookiesAutenticacao, lerCookie } from './cookies-autenticacao';

const rotaSemPolitica = (): ErroDominio =>
  new ErroDominio({
    codigo: 'ACESSO_ROTA_SEM_POLITICA',
    tipo: 'PROIBIDO',
    mensagemUsuario: 'Você não tem acesso a esta ação.',
  });

/**
 * Guarda global de sessão (spec 002, fluxo 5): falha fechada para rota sem política, valida o
 * cookie de sessão e preenche o contexto da requisição e do log.
 */
@Injectable()
export class SessaoGuarda implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly validarSessao: ValidarSessaoCasoDeUso,
    private readonly identidade: IdentidadeRequisicao,
    private readonly cookies: CookiesAutenticacao,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SessaoGuarda.name);
  }

  async canActivate(execucao: ExecutionContext): Promise<boolean> {
    if (execucao.getType() !== 'http') return true;
    const alvos = [execucao.getHandler(), execucao.getClass()];
    const politica = this.reflector.getAllAndOverride<PoliticaAcesso | undefined>(
      METADADO_POLITICA_ACESSO,
      alvos,
    );
    const req = execucao.switchToHttp().getRequest<Request>();
    if (politica === undefined) {
      this.logger.error({ rota: `${req.method} ${req.path}` }, 'rota sem politica de acesso');
      throw rotaSemPolitica();
    }
    // Rotas da API pública (spec 009) autenticam só pela chave, na guarda própria (RF12).
    if (politica === 'PUBLICA' || politica === 'CHAVE_API') return true;

    // Chave de API (Bearer) é da guarda da API pública (spec 009): nunca usa o cookie.
    if (req.get('authorization')?.toLowerCase().startsWith('bearer ') === true) {
      throw IdentidadeErros.naoAutenticado();
    }
    const token = lerCookie(req, COOKIE_SESSAO);
    if (token === undefined) throw IdentidadeErros.naoAutenticado();

    let validada;
    try {
      validada = await this.validarSessao.executar({ token });
    } catch (erro) {
      if (erro instanceof ErroDominio && erro.tipo === 'NAO_AUTENTICADO') {
        this.cookies.apagarSessao(execucao.switchToHttp().getResponse<Response>());
      }
      throw erro;
    }
    const { sessao, usuario, doisFatoresAtivo } = validada;

    const exigeContaVerificada = this.reflector.getAllAndOverride<boolean | undefined>(
      METADADO_EXIGE_CONTA_VERIFICADA,
      alvos,
    );
    if (exigeContaVerificada === true) {
      if (!usuario.ehEmailConfirmado()) throw IdentidadeErros.emailNaoConfirmado();
      if (!usuario.estaCompleto()) throw IdentidadeErros.cadastroIncompleto();
    }

    this.identidade.definir(req, {
      usuarioId: usuario.id,
      sessaoId: sessao.id,
      ...(sessao.organizacaoAtivaId === null ? {} : { organizacaoId: sessao.organizacaoAtivaId }),
      perfilPlataforma: usuario.perfilPlataforma,
      segundoFatorVerificado: sessao.segundoFatorVerificado,
      emailConfirmado: usuario.ehEmailConfirmado(),
      cadastroCompleto: usuario.estaCompleto(),
      doisFatoresAtivo,
    });
    return true;
  }
}
