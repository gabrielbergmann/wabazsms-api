import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ApenasSessao } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { COOKIE_SESSAO } from '../../../compartilhado/apresentacao/seguranca/guarda-origem';
import { AtivarDoisFatoresCasoDeUso } from '../aplicacao/casos-de-uso/ativar-dois-fatores.caso-de-uso';
import { CompletarCadastroCasoDeUso } from '../aplicacao/casos-de-uso/completar-cadastro.caso-de-uso';
import {
  type ConfiguracaoDoisFatores,
  ConfigurarDoisFatoresCasoDeUso,
} from '../aplicacao/casos-de-uso/configurar-dois-fatores.caso-de-uso';
import { DesativarDoisFatoresCasoDeUso } from '../aplicacao/casos-de-uso/desativar-dois-fatores.caso-de-uso';
import { GerarCodigosRecuperacaoCasoDeUso } from '../aplicacao/casos-de-uso/gerar-codigos-recuperacao.caso-de-uso';
import { ObterSessaoAtualCasoDeUso } from '../aplicacao/casos-de-uso/obter-sessao-atual.caso-de-uso';
import { IdentidadeErros } from '../dominio/identidade.erros';
import { CookiesAutenticacao, lerCookie } from './cookies-autenticacao';
import {
  type CodigoDoisFatoresEntrada,
  codigoDoisFatoresEsquema,
  codigosRecuperacaoEsquema,
  type CodigoTotpEntrada,
  codigoTotpEsquema,
  type CompletarCadastroEntrada,
  completarCadastroEsquema,
  configuracaoDoisFatoresEsquema,
  type SessaoAtualResposta,
  sessaoAtualEsquema,
} from './identidade.esquemas';
import { paraSessaoAtualResposta } from './mapeadores';
import { agenteUsuarioDe, ipDe } from './requisicao';

/** Dados da própria conta: documento e verificação em duas etapas (RF31 a RF35). */
@ApiTags('conta')
@Controller('conta')
export class ContaControlador {
  constructor(
    private readonly completarCadastro: CompletarCadastroCasoDeUso,
    private readonly obterSessaoAtual: ObterSessaoAtualCasoDeUso,
    private readonly configurarDoisFatores: ConfigurarDoisFatoresCasoDeUso,
    private readonly ativarDoisFatores: AtivarDoisFatoresCasoDeUso,
    private readonly desativarDoisFatores: DesativarDoisFatoresCasoDeUso,
    private readonly gerarCodigosRecuperacao: GerarCodigosRecuperacaoCasoDeUso,
    private readonly cookies: CookiesAutenticacao,
  ) {}

  @Post('completar-cadastro')
  @ApenasSessao()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'completarCadastro', summary: 'Informa o CPF ou CNPJ' })
  @ApiResponse({ status: 200, standardSchema: sessaoAtualEsquema })
  async completar(
    @Body({ schema: completarCadastroEsquema }) corpo: CompletarCadastroEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Req() req: Request,
  ): Promise<SessaoAtualResposta> {
    await this.completarCadastro.executar({
      usuarioId: usuario.usuarioId,
      documento: corpo.documento,
    });
    const tokenSessao = lerCookie(req, COOKIE_SESSAO);
    if (tokenSessao === undefined) throw IdentidadeErros.naoAutenticado();
    return paraSessaoAtualResposta(await this.obterSessaoAtual.executar({ tokenSessao }));
  }

  @Post('dois-fatores/configuracao')
  @ApenasSessao()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'configurarDoisFatores', summary: 'Gera o segredo TOTP pendente' })
  @ApiResponse({ status: 200, standardSchema: configuracaoDoisFatoresEsquema })
  configurar(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<ConfiguracaoDoisFatores> {
    return this.configurarDoisFatores.executar({ usuarioId: usuario.usuarioId });
  }

  @Post('dois-fatores/ativar')
  @ApenasSessao()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'ativarDoisFatores',
    summary: 'Ativa a 2FA; troca a sessão e encerra as demais',
  })
  @ApiResponse({ status: 200, standardSchema: codigosRecuperacaoEsquema })
  async ativar(
    @Body({ schema: codigoTotpEsquema }) corpo: CodigoTotpEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ codigosRecuperacao: string[] }> {
    const { codigosRecuperacao, tokenSessao } = await this.ativarDoisFatores.executar({
      usuarioId: usuario.usuarioId,
      sessaoIdAtual: usuario.sessaoId,
      codigo: corpo.codigo,
      ip: ipDe(req),
      agenteUsuario: agenteUsuarioDe(req),
    });
    this.cookies.definirSessao(res, tokenSessao);
    return { codigosRecuperacao };
  }

  @Post('dois-fatores/desativar')
  @ApenasSessao()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'desativarDoisFatores', summary: 'Desativa a 2FA' })
  async desativar(
    @Body({ schema: codigoDoisFatoresEsquema }) corpo: CodigoDoisFatoresEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Req() req: Request,
  ): Promise<void> {
    await this.desativarDoisFatores.executar({
      usuarioId: usuario.usuarioId,
      codigo: corpo.codigo,
      codigoRecuperacao: corpo.codigoRecuperacao,
      ip: ipDe(req),
    });
  }

  @Post('dois-fatores/codigos-recuperacao')
  @ApenasSessao()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'gerarCodigosRecuperacao', summary: 'Gera 10 códigos novos' })
  @ApiResponse({ status: 200, standardSchema: codigosRecuperacaoEsquema })
  async codigos(
    @Body({ schema: codigoTotpEsquema }) corpo: CodigoTotpEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Req() req: Request,
  ): Promise<{ codigosRecuperacao: string[] }> {
    const codigosRecuperacao = await this.gerarCodigosRecuperacao.executar({
      usuarioId: usuario.usuarioId,
      codigo: corpo.codigo,
      ip: ipDe(req),
    });
    return { codigosRecuperacao };
  }
}
