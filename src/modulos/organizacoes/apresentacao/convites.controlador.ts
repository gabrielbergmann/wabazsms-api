import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { Publica } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { CancelarConviteCasoDeUso } from '../aplicacao/casos-de-uso/cancelar-convite.caso-de-uso';
import { ConsultarConviteCasoDeUso } from '../aplicacao/casos-de-uso/consultar-convite.caso-de-uso';
import { CriarConviteCasoDeUso } from '../aplicacao/casos-de-uso/criar-convite.caso-de-uso';
import { ListarConvitesCasoDeUso } from '../aplicacao/casos-de-uso/listar-convites.caso-de-uso';
import { ReenviarConviteCasoDeUso } from '../aplicacao/casos-de-uso/reenviar-convite.caso-de-uso';
import { atorDe, paraConviteConsultaResposta, paraConviteResposta } from './mapeadores';
import {
  type ConsultarConviteEntrada,
  consultarConviteEsquema,
  type ConviteConsultaResposta,
  type ConviteResposta,
  conviteConsultaEsquema,
  conviteEsquema,
  type CriarConviteEntrada,
  criarConviteEsquema,
  type IdEntrada,
  idEsquema,
  type ListarConvitesEntrada,
  listarConvitesEsquema,
  type PaginaConvitesResposta,
  paginaConvitesEsquema,
} from './organizacoes.esquemas';

/**
 * Convites da organização ativa (RF16 a RF21 da spec 003). O aceite com conta
 * (`POST /v1/convites/aceitar`) fica no módulo identidade, porque grava a sessão.
 */
@ApiTags('convites')
@Controller('convites')
export class ConvitesControlador {
  constructor(
    private readonly listarConvites: ListarConvitesCasoDeUso,
    private readonly criarConvite: CriarConviteCasoDeUso,
    private readonly reenviarConvite: ReenviarConviteCasoDeUso,
    private readonly cancelarConvite: CancelarConviteCasoDeUso,
    private readonly consultarConvite: ConsultarConviteCasoDeUso,
  ) {}

  @Get()
  @ExigePermissao('equipe:gerenciar')
  @ApiOperation({ operationId: 'listarConvites', summary: 'Convites da organização, paginados' })
  @ApiResponse({ status: 200, standardSchema: paginaConvitesEsquema })
  async listar(
    @Query({ schema: listarConvitesEsquema }) filtro: ListarConvitesEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaConvitesResposta> {
    const pagina = await this.listarConvites.executar({
      organizacaoId: atorDe(usuario).organizacaoId,
      pagina: filtro.pagina,
      tamanho: filtro.tamanho,
      ...(filtro.situacao === undefined ? {} : { situacao: filtro.situacao }),
    });
    return { ...pagina, itens: pagina.itens.map(paraConviteResposta) };
  }

  @Post()
  @ExigePermissao('equipe:gerenciar')
  @ApiOperation({ operationId: 'criarConvite', summary: 'Convida um e-mail com um perfil' })
  @ApiResponse({ status: 201, standardSchema: conviteEsquema })
  async criar(
    @Body({ schema: criarConviteEsquema }) corpo: CriarConviteEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ConviteResposta> {
    return paraConviteResposta(
      await this.criarConvite.executar({
        ator: atorDe(usuario),
        email: corpo.email,
        perfil: corpo.perfil,
      }),
    );
  }

  @Post('consultar')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'consultarConvite',
    summary: 'Dados do convite de um token (tela do convite)',
  })
  @ApiResponse({ status: 200, standardSchema: conviteConsultaEsquema })
  async consultar(
    @Body({ schema: consultarConviteEsquema }) corpo: ConsultarConviteEntrada,
  ): Promise<ConviteConsultaResposta> {
    return paraConviteConsultaResposta(
      await this.consultarConvite.executar({ token: corpo.token }),
    );
  }

  @Post(':id/reenviar')
  @ExigePermissao('equipe:gerenciar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'reenviarConvite', summary: 'Reenvia o convite com token novo' })
  @ApiResponse({ status: 200, standardSchema: conviteEsquema })
  async reenviar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ConviteResposta> {
    return paraConviteResposta(
      await this.reenviarConvite.executar({ ator: atorDe(usuario), conviteId: parametros.id }),
    );
  }

  @Post(':id/cancelar')
  @ExigePermissao('equipe:gerenciar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: 'cancelarConvite', summary: 'Cancela um convite pendente' })
  @ApiResponse({ status: 200, standardSchema: conviteEsquema })
  async cancelar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ConviteResposta> {
    return paraConviteResposta(
      await this.cancelarConvite.executar({ ator: atorDe(usuario), conviteId: parametros.id }),
    );
  }
}
