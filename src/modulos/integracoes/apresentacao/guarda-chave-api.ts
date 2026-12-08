import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { obterContextoRequisicao } from '../../../compartilhado/apresentacao/contexto-requisicao';
import { IdentidadeRequisicao } from '../../../compartilhado/apresentacao/identidade-requisicao';
import { ErroDominio } from '../../../compartilhado/dominio/erro-dominio';
import { AutenticarChaveApiCasoDeUso } from '../aplicacao/casos-de-uso/autenticar-chave-api.caso-de-uso';
import type { EscopoChaveApi } from '../dominio/escopo-chave-api';
import { METADADO_ESCOPOS_CHAVE_API } from './escopos-chave-api.decorator';

/**
 * Guarda das rotas `/v1/publica` (spec 009, Design técnico, Autenticação): lê `Authorization`,
 * autentica a chave com os escopos da rota e grava no contexto a organização dona, o criador
 * da chave e o id da chave (ADR-003). Ligada pelo `@AutenticacaoChaveApi()`; roda depois das
 * guardas globais, que deixam passar a política `CHAVE_API` sem olhar o cookie (RF12).
 */
@Injectable()
export class GuardaChaveApi implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly autenticar: AutenticarChaveApiCasoDeUso,
    private readonly identidade: IdentidadeRequisicao,
  ) {}

  async canActivate(execucao: ExecutionContext): Promise<boolean> {
    const http = execucao.switchToHttp();
    const req = http.getRequest<Request>();
    const escopos =
      this.reflector.getAllAndOverride<readonly EscopoChaveApi[] | undefined>(
        METADADO_ESCOPOS_CHAVE_API,
        [execucao.getHandler(), execucao.getClass()],
      ) ?? [];
    try {
      const chave = await this.autenticar.executar({
        autorizacao: req.get('authorization'),
        ip: obterContextoRequisicao(req).ip,
        escopos,
      });
      this.identidade.definir(req, chave);
      return true;
    } catch (erro) {
      // RF10: o 429 por falhas do IP também leva `Retry-After`, como o do limitador.
      const segundos = erro instanceof ErroDominio ? erro.contexto['reiniciaEmSegundos'] : null;
      if (typeof segundos === 'number') {
        http.getResponse<Response>().setHeader('Retry-After', String(segundos));
      }
      throw erro;
    }
  }
}
