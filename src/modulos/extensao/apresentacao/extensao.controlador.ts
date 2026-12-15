import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AcessoExtensao } from '../../../compartilhado/apresentacao/acesso/acesso-extensao.decorator';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  ExigeContaVerificada,
  Publica,
} from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import {
  Contexto,
  type ContextoRequisicao,
} from '../../../compartilhado/apresentacao/contexto-requisicao';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { AutorizarExtensaoCasoDeUso } from '../aplicacao/casos-de-uso/autorizar-extensao.caso-de-uso';
import { ConectarExtensaoCasoDeUso } from '../aplicacao/casos-de-uso/conectar-extensao.caso-de-uso';
import { DesconectarExtensaoCasoDeUso } from '../aplicacao/casos-de-uso/desconectar-extensao.caso-de-uso';
import { ListarPedidosExtensaoCasoDeUso } from '../aplicacao/casos-de-uso/listar-pedidos-extensao.caso-de-uso';
import {
  type AutorizacaoExtensaoResposta,
  type AutorizarExtensaoCorpo,
  autorizacaoExtensaoEsquema,
  autorizarExtensaoEsquema,
  type ConectarExtensaoCorpo,
  conectarExtensaoEsquema,
  type ExtensaoConectadaResposta,
  extensaoConectadaEsquema,
  type ListaPedidosExtensaoResposta,
  listaPedidosExtensaoEsquema,
} from './extensao.esquemas';
import { organizacaoAtiva, paraListaPedidosExtensao } from './mapeadores';

/**
 * Extensão de navegador (spec 012). O login acontece no app, que autoriza com o cookie; a
 * extensão troca o código pelo token próprio e, com ele, só lê os códigos dos pedidos abertos.
 */
@ApiTags('extensao')
@Controller('extensao')
export class ExtensaoControlador {
  constructor(
    private readonly autorizarExtensao: AutorizarExtensaoCasoDeUso,
    private readonly conectarExtensao: ConectarExtensaoCasoDeUso,
    private readonly listarPedidos: ListarPedidosExtensaoCasoDeUso,
    private readonly desconectarExtensao: DesconectarExtensaoCasoDeUso,
  ) {}

  @Post('autorizacoes')
  @ExigePermissao('pedidos:ler')
  @ExigeContaVerificada()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'autorizarExtensao',
    summary: 'Autoriza a extensão e devolve o endereço de retorno com o código de uso único',
  })
  @ApiResponse({ status: 201, standardSchema: autorizacaoExtensaoEsquema })
  async autorizar(
    @Body({ schema: autorizarExtensaoEsquema }) corpo: AutorizarExtensaoCorpo,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<AutorizacaoExtensaoResposta> {
    const { enderecoRetorno, expiraEm } = await this.autorizarExtensao.executar({
      ...corpo,
      usuarioId: usuario.usuarioId,
      sessaoId: usuario.sessaoId,
      organizacaoId: organizacaoAtiva(usuario),
      doisFatoresAtivo: usuario.doisFatoresAtivo,
      segundoFatorVerificado: usuario.segundoFatorVerificado,
    });
    return { enderecoRetorno, expiraEm: expiraEm.toISOString() };
  }

  @Post('sessoes')
  @Publica()
  @LimitarRequisicoes('autenticacao')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'conectarExtensao',
    summary: 'Troca o código de autorização pelo token da extensão (PKCE S256)',
  })
  @ApiResponse({ status: 201, standardSchema: extensaoConectadaEsquema })
  async conectar(
    @Body({ schema: conectarExtensaoEsquema }) corpo: ConectarExtensaoCorpo,
    @Contexto() contexto: ContextoRequisicao,
    @Req() req: Request,
  ): Promise<ExtensaoConectadaResposta> {
    const conectada = await this.conectarExtensao.executar({
      ...corpo,
      ip: contexto.ip,
      agenteUsuario: req.get('user-agent') ?? '',
      rastreio: contexto.requestId,
    });
    return {
      token: conectada.token,
      expiraEm: conectada.expiraEm.toISOString(),
      usuario: { nome: conectada.nomeUsuario },
      organizacao: { nome: conectada.nomeOrganizacao },
    };
  }

  @Get('pedidos')
  @AcessoExtensao('pedidos:ler')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'listarPedidosExtensao',
    summary: 'Pedidos abertos da organização com o código, para a extensão',
  })
  @ApiResponse({ status: 200, standardSchema: listaPedidosExtensaoEsquema })
  async pedidos(
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<ListaPedidosExtensaoResposta> {
    return paraListaPedidosExtensao(
      await this.listarPedidos.executar({ organizacaoId: organizacaoAtiva(usuario) }),
    );
  }

  @Delete('sessao')
  @AcessoExtensao()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'desconectarExtensao',
    summary: 'Encerra a sessão da extensão',
  })
  async desconectar(@UsuarioAtual() usuario: UsuarioAutenticado): Promise<void> {
    await this.desconectarExtensao.executar({
      usuarioId: usuario.usuarioId,
      sessaoId: usuario.sessaoId,
      organizacaoId: usuario.organizacaoId,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
  }
}
