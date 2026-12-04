import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  ApenasSessao,
  Publica,
} from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { COOKIE_SESSAO } from '../../../compartilhado/apresentacao/seguranca/guarda-origem';
import { CadastrarUsuarioCasoDeUso } from '../aplicacao/casos-de-uso/cadastrar-usuario.caso-de-uso';
import { ConfirmarEmailCasoDeUso } from '../aplicacao/casos-de-uso/confirmar-email.caso-de-uso';
import { EntrarComSenhaCasoDeUso } from '../aplicacao/casos-de-uso/entrar-com-senha.caso-de-uso';
import { ObterSessaoAtualCasoDeUso } from '../aplicacao/casos-de-uso/obter-sessao-atual.caso-de-uso';
import { RedefinirSenhaCasoDeUso } from '../aplicacao/casos-de-uso/redefinir-senha.caso-de-uso';
import { ReenviarConfirmacaoEmailCasoDeUso } from '../aplicacao/casos-de-uso/reenviar-confirmacao-email.caso-de-uso';
import { SairCasoDeUso } from '../aplicacao/casos-de-uso/sair.caso-de-uso';
import { SolicitarRedefinicaoSenhaCasoDeUso } from '../aplicacao/casos-de-uso/solicitar-redefinicao-senha.caso-de-uso';
import { VerificarSegundoFatorLoginCasoDeUso } from '../aplicacao/casos-de-uso/verificar-segundo-fator-login.caso-de-uso';
import { PROVEDOR_OIDC, type ProvedorOidcPorta } from '../aplicacao/portas/provedor-oidc.porta';
import { COOKIE_DESAFIO_2FA, CookiesAutenticacao, lerCookie } from './cookies-autenticacao';
import {
  type CadastroEntrada,
  cadastroEsquema,
  type CodigoDoisFatoresEntrada,
  codigoDoisFatoresEsquema,
  type ConfirmarEmailEntrada,
  confirmarEmailEsquema,
  emailConfirmadoEsquema,
  type EsqueciSenhaEntrada,
  esqueciSenhaEsquema,
  type LoginEntrada,
  loginEsquema,
  mensagemEsquema,
  opcoesAutenticacaoEsquema,
  type RedefinirSenhaEntrada,
  redefinirSenhaEsquema,
  resultadoLoginEsquema,
  resultadoSegundoFatorEsquema,
  type SessaoAtualResposta,
  sessaoAtualEsquema,
} from './identidade.esquemas';
import { paraSessaoAtualResposta } from './mapeadores';
import { agenteUsuarioDe, ipDe } from './requisicao';

const MENSAGEM_ESQUECI_SENHA =
  'Se existir uma conta com este e-mail, enviaremos um link para redefinir a senha.';

@ApiTags('autenticacao')
@Controller('autenticacao')
export class AutenticacaoControlador {
  constructor(
    private readonly cadastrar: CadastrarUsuarioCasoDeUso,
    private readonly entrarComSenha: EntrarComSenhaCasoDeUso,
    private readonly verificarSegundoFator: VerificarSegundoFatorLoginCasoDeUso,
    private readonly sair: SairCasoDeUso,
    private readonly confirmarEmail: ConfirmarEmailCasoDeUso,
    private readonly reenviarConfirmacao: ReenviarConfirmacaoEmailCasoDeUso,
    private readonly solicitarRedefinicao: SolicitarRedefinicaoSenhaCasoDeUso,
    private readonly redefinirSenha: RedefinirSenhaCasoDeUso,
    private readonly obterSessaoAtual: ObterSessaoAtualCasoDeUso,
    private readonly cookies: CookiesAutenticacao,
    @Inject(PROVEDOR_OIDC) private readonly provedorOidc: ProvedorOidcPorta,
  ) {}

  @Get('opcoes')
  @Publica()
  @ApiOperation({ operationId: 'obterOpcoesAutenticacao', summary: 'Formas de entrar disponíveis' })
  @ApiResponse({ status: 200, standardSchema: opcoesAutenticacaoEsquema })
  opcoes(): { googleHabilitado: boolean } {
    return { googleHabilitado: this.provedorOidc.habilitado() };
  }

  @Post('cadastro')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @ApiOperation({ operationId: 'cadastrar', summary: 'Cria a conta e já entra (cookie de sessão)' })
  @ApiResponse({ status: 201, standardSchema: sessaoAtualEsquema })
  async cadastro(
    @Body({ schema: cadastroEsquema }) corpo: CadastroEntrada,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoAtualResposta> {
    const { tokenSessao } = await this.cadastrar.executar({
      nome: corpo.nome,
      email: corpo.email,
      senha: corpo.senha,
      documento: corpo.documento,
      tokenTurnstile: corpo.tokenTurnstile ?? '',
      ...(corpo.tokenConvite === undefined ? {} : { tokenConvite: corpo.tokenConvite }),
      ip: ipDe(req),
      agenteUsuario: agenteUsuarioDe(req),
    });
    this.cookies.definirSessao(res, tokenSessao);
    return paraSessaoAtualResposta(await this.obterSessaoAtual.executar({ tokenSessao }));
  }

  @Post('login')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'entrar', summary: 'Login com e-mail e senha' })
  @ApiResponse({ status: 200, standardSchema: resultadoLoginEsquema })
  async login(
    @Body({ schema: loginEsquema }) corpo: LoginEntrada,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ resultado: 'AUTENTICADO' | 'SEGUNDO_FATOR_EXIGIDO' }> {
    const resultado = await this.entrarComSenha.executar({
      email: corpo.email,
      senha: corpo.senha,
      tokenTurnstile: corpo.tokenTurnstile ?? '',
      ip: ipDe(req),
      agenteUsuario: agenteUsuarioDe(req),
    });
    if (resultado.resultado === 'SEGUNDO_FATOR_EXIGIDO') {
      this.cookies.definirDesafio(res, resultado.tokenDesafio);
    } else {
      this.cookies.definirSessao(res, resultado.tokenSessao);
    }
    return { resultado: resultado.resultado };
  }

  @Post('segundo-fator')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'verificarSegundoFator',
    summary: 'Conclui o login com o código 2FA',
  })
  @ApiResponse({ status: 200, standardSchema: resultadoSegundoFatorEsquema })
  async segundoFator(
    @Body({ schema: codigoDoisFatoresEsquema }) corpo: CodigoDoisFatoresEntrada,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ resultado: 'AUTENTICADO'; retorno: string | null }> {
    const { tokenSessao, retorno } = await this.verificarSegundoFator.executar({
      tokenDesafio: lerCookie(req, COOKIE_DESAFIO_2FA),
      codigo: corpo.codigo,
      codigoRecuperacao: corpo.codigoRecuperacao,
      ip: ipDe(req),
      agenteUsuario: agenteUsuarioDe(req),
    });
    this.cookies.apagarDesafio(res);
    this.cookies.definirSessao(res, tokenSessao);
    return { resultado: 'AUTENTICADO', retorno };
  }

  @Post('sair')
  @ApenasSessao()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'sair', summary: 'Encerra a sessão atual' })
  async sairDaSessao(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const tokenSessao = lerCookie(req, COOKIE_SESSAO);
    if (tokenSessao !== undefined) await this.sair.executar({ tokenSessao });
    this.cookies.apagarSessao(res);
  }

  @Post('email/confirmar')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'confirmarEmail', summary: 'Confirma o e-mail pelo token do link' })
  @ApiResponse({ status: 200, standardSchema: emailConfirmadoEsquema })
  confirmar(
    @Body({ schema: confirmarEmailEsquema }) corpo: ConfirmarEmailEntrada,
  ): Promise<{ emailConfirmado: true; cadastroCompleto: boolean }> {
    return this.confirmarEmail.executar({ token: corpo.token });
  }

  @Post('email/reenviar-confirmacao')
  @ApenasSessao()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    operationId: 'reenviarConfirmacaoEmail',
    summary: 'Reenvia o e-mail (3 por hora)',
  })
  async reenviar(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<void> {
    await this.reenviarConfirmacao.executar({ usuarioId: usuario.usuarioId });
  }

  @Post('senha/esqueci')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    operationId: 'esqueciSenha',
    summary: 'Envia o link de redefinição, se a conta existir',
  })
  @ApiResponse({ status: 202, standardSchema: mensagemEsquema })
  async esqueci(
    @Body({ schema: esqueciSenhaEsquema }) corpo: EsqueciSenhaEntrada,
    @Req() req: Request,
  ): Promise<{ mensagem: string }> {
    await this.solicitarRedefinicao.executar({
      email: corpo.email,
      tokenTurnstile: corpo.tokenTurnstile ?? '',
      ip: ipDe(req),
    });
    return { mensagem: MENSAGEM_ESQUECI_SENHA };
  }

  @Post('senha/redefinir')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'redefinirSenha', summary: 'Troca a senha pelo token do link' })
  async redefinir(
    @Body({ schema: redefinirSenhaEsquema }) corpo: RedefinirSenhaEntrada,
  ): Promise<void> {
    await this.redefinirSenha.executar({ token: corpo.token, novaSenha: corpo.novaSenha });
  }
}
