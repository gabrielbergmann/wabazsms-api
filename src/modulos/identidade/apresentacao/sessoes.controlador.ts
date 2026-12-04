import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ApenasSessao } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { COOKIE_SESSAO } from '../../../compartilhado/apresentacao/seguranca/guarda-origem';
import { AceitarConviteNaSessaoCasoDeUso } from '../aplicacao/casos-de-uso/aceitar-convite-na-sessao.caso-de-uso';
import { EncerrarOutrasSessoesCasoDeUso } from '../aplicacao/casos-de-uso/encerrar-outras-sessoes.caso-de-uso';
import { EncerrarSessaoCasoDeUso } from '../aplicacao/casos-de-uso/encerrar-sessao.caso-de-uso';
import { ListarSessoesCasoDeUso } from '../aplicacao/casos-de-uso/listar-sessoes.caso-de-uso';
import { ObterSessaoAtualCasoDeUso } from '../aplicacao/casos-de-uso/obter-sessao-atual.caso-de-uso';
import { TrocarOrganizacaoAtivaCasoDeUso } from '../aplicacao/casos-de-uso/trocar-organizacao-ativa.caso-de-uso';
import { IdentidadeErros } from '../dominio/identidade.erros';
import { lerCookie } from './cookies-autenticacao';
import {
  type AceitarConviteEntrada,
  aceitarConviteEsquema,
  type IdSessaoEntrada,
  idSessaoEsquema,
  type ListaSessoesResposta,
  listaSessoesEsquema,
  type SessaoAtualResposta,
  sessaoAtualEsquema,
  type TrocarOrganizacaoAtivaEntrada,
  trocarOrganizacaoAtivaEsquema,
} from './identidade.esquemas';
import { paraListaSessoesResposta, paraSessaoAtualResposta } from './mapeadores';

/**
 * Sessão atual e gestão das sessões abertas (RF19 a RF24 da spec 002). A troca da organização
 * ativa e o aceite de convite com conta (spec 003) ficam aqui porque gravam a sessão e devolvem
 * a `SessaoAtual`; as regras de membro e convite são do módulo organizacoes.
 */
@ApiTags('sessoes')
@Controller()
export class SessoesControlador {
  constructor(
    private readonly obterSessaoAtual: ObterSessaoAtualCasoDeUso,
    private readonly listarSessoes: ListarSessoesCasoDeUso,
    private readonly encerrarSessao: EncerrarSessaoCasoDeUso,
    private readonly encerrarOutras: EncerrarOutrasSessoesCasoDeUso,
    private readonly trocarOrganizacaoAtiva: TrocarOrganizacaoAtivaCasoDeUso,
    private readonly aceitarConvite: AceitarConviteNaSessaoCasoDeUso,
  ) {}

  @Get('sessao')
  @ApenasSessao()
  @ApiOperation({
    operationId: 'obterSessaoAtual',
    summary: 'Usuário, organizações e sessão atual',
  })
  @ApiResponse({ status: 200, standardSchema: sessaoAtualEsquema })
  atual(@Req() req: Request): Promise<SessaoAtualResposta> {
    return this.sessaoAtual(req);
  }

  @Put('sessao/organizacao-ativa')
  @ApenasSessao()
  @ApiOperation({
    operationId: 'trocarOrganizacaoAtiva',
    summary: 'Troca a organização ativa da sessão (membro ativo)',
  })
  @ApiResponse({ status: 200, standardSchema: sessaoAtualEsquema })
  async trocarOrganizacao(
    @Body({ schema: trocarOrganizacaoAtivaEsquema }) corpo: TrocarOrganizacaoAtivaEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Req() req: Request,
  ): Promise<SessaoAtualResposta> {
    await this.trocarOrganizacaoAtiva.executar({
      usuarioId: usuario.usuarioId,
      sessaoId: usuario.sessaoId,
      organizacaoId: corpo.organizacaoId,
    });
    return this.sessaoAtual(req);
  }

  @Post('convites/aceitar')
  @ApenasSessao()
  @HttpCode(HttpStatus.OK)
  @ApiTags('convites')
  @ApiOperation({
    operationId: 'aceitarConvite',
    summary: 'Aceita o convite do e-mail da conta e torna a organização a ativa',
  })
  @ApiResponse({ status: 200, standardSchema: sessaoAtualEsquema })
  async aceitarConviteComConta(
    @Body({ schema: aceitarConviteEsquema }) corpo: AceitarConviteEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Req() req: Request,
  ): Promise<SessaoAtualResposta> {
    await this.aceitarConvite.executar({
      token: corpo.token,
      usuarioId: usuario.usuarioId,
      sessaoId: usuario.sessaoId,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
    return this.sessaoAtual(req);
  }

  @Get('sessoes')
  @ApenasSessao()
  @ApiOperation({ operationId: 'listarSessoes', summary: 'Sessões abertas do usuário' })
  @ApiResponse({ status: 200, standardSchema: listaSessoesEsquema })
  async listar(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<ListaSessoesResposta> {
    const sessoes = await this.listarSessoes.executar({
      usuarioId: usuario.usuarioId,
      sessaoIdAtual: usuario.sessaoId,
    });
    return paraListaSessoesResposta(sessoes);
  }

  @Delete('sessoes/:id')
  @ApenasSessao()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'encerrarSessao', summary: 'Encerra uma sessão do usuário' })
  async encerrar(
    @Param({ schema: idSessaoEsquema }) parametros: IdSessaoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.encerrarSessao.executar({ usuarioId: usuario.usuarioId, sessaoId: parametros.id });
  }

  @Post('sessoes/encerrar-outras')
  @ApenasSessao()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'encerrarOutrasSessoes',
    summary: 'Encerra todas as outras sessões',
  })
  async encerrarTodasAsOutras(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<void> {
    await this.encerrarOutras.executar({
      usuarioId: usuario.usuarioId,
      sessaoIdAtual: usuario.sessaoId,
    });
  }

  private async sessaoAtual(req: Request): Promise<SessaoAtualResposta> {
    const tokenSessao = lerCookie(req, COOKIE_SESSAO);
    if (tokenSessao === undefined) throw IdentidadeErros.naoAutenticado();
    return paraSessaoAtualResposta(await this.obterSessaoAtual.executar({ tokenSessao }));
  }
}
