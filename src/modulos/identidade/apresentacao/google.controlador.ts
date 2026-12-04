import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { Publica } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import {
  ConcluirLoginGoogleCasoDeUso,
  type ErroLoginGoogle,
} from '../aplicacao/casos-de-uso/concluir-login-google.caso-de-uso';
import { IniciarLoginGoogleCasoDeUso } from '../aplicacao/casos-de-uso/iniciar-login-google.caso-de-uso';
import { OPCOES_IDENTIDADE, type OpcoesIdentidade, urlDoApp } from '../aplicacao/opcoes-identidade';
import { COOKIE_TENTATIVA_OAUTH, CookiesAutenticacao, lerCookie } from './cookies-autenticacao';
import { caminhoRetorno } from './identidade.esquemas';
import { agenteUsuarioDe, ipDe } from './requisicao';

const CAMINHO_SEGUNDO_FATOR = '/entrar/segundo-fator';
const RETORNO_PADRAO = '/';

/** Query recebida sem o caminho (`code=...&state=...`); a URL base vem da configuração. */
function queryDe(req: Request): string {
  const inicio = req.originalUrl.indexOf('?');
  return inicio === -1 ? '' : req.originalUrl.slice(inicio);
}

/** Login com Google (RF26 a RF31): sempre responde `302` para o Google ou para o app. */
@ApiTags('autenticacao')
@Controller('autenticacao/google')
export class GoogleControlador {
  constructor(
    private readonly iniciarLogin: IniciarLoginGoogleCasoDeUso,
    private readonly concluirLogin: ConcluirLoginGoogleCasoDeUso,
    private readonly cookies: CookiesAutenticacao,
    @Inject(OPCOES_IDENTIDADE) private readonly opcoes: OpcoesIdentidade,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(GoogleControlador.name);
  }

  @Get('inicio')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @ApiOperation({ operationId: 'iniciarLoginGoogle', summary: 'Redireciona para o Google' })
  @ApiResponse({ status: 302, description: 'Google, ou o app com `erro` na query' })
  async inicio(
    @Query('retorno') retornoInformado: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    // Caminho inválido não é erro: volta para a página inicial do app.
    const lido = caminhoRetorno.safeParse(retornoInformado);
    const retorno = lido.success ? lido.data : RETORNO_PADRAO;
    try {
      const inicio = await this.iniciarLogin.executar({ retorno });
      if (inicio.tipo === 'DESATIVADO') {
        this.redirecionarComErro(res, 'GOOGLE_DESATIVADO');
        return;
      }
      this.cookies.definirTentativaOauth(res, inicio.idTentativa);
      res.redirect(302, inicio.url);
    } catch (erro) {
      this.logger.warn(
        { erro: erro instanceof Error ? erro.name : 'desconhecido' },
        'google_inicio_falhou',
      );
      this.redirecionarComErro(res, 'GOOGLE_FALHOU');
    }
  }

  @Get('retorno')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @ApiOperation({
    operationId: 'concluirLoginGoogle',
    summary: 'Retorno do Google (uso do navegador)',
  })
  @ApiResponse({ status: 302, description: 'App: sessão criada, segundo fator ou `erro`' })
  async retorno(@Req() req: Request, @Res() res: Response): Promise<void> {
    const idTentativa = lerCookie(req, COOKIE_TENTATIVA_OAUTH);
    this.cookies.apagarTentativaOauth(res);
    const resultado = await this.concluirLogin.executar({
      idTentativa,
      parametrosRetorno: queryDe(req),
      ip: ipDe(req),
      agenteUsuario: agenteUsuarioDe(req),
    });
    switch (resultado.tipo) {
      case 'ERRO':
        this.redirecionarComErro(res, resultado.erro);
        return;
      case 'SEGUNDO_FATOR_EXIGIDO':
        this.cookies.definirDesafio(res, resultado.tokenDesafio);
        res.redirect(302, urlDoApp(this.opcoes.appUrl, CAMINHO_SEGUNDO_FATOR));
        return;
      case 'AUTENTICADO':
        this.cookies.definirSessao(res, resultado.tokenSessao);
        res.redirect(302, urlDoApp(this.opcoes.appUrl, resultado.destino));
        return;
    }
  }

  private redirecionarComErro(res: Response, erro: ErroLoginGoogle): void {
    res.redirect(302, urlDoApp(this.opcoes.appUrl, `/entrar?erro=${erro}`));
  }
}
