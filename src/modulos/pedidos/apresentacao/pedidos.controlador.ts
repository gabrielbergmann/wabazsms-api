import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import { ExigeContaVerificada } from '../../../compartilhado/apresentacao/acesso/politica-acesso.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { Idempotente } from '../../../compartilhado/apresentacao/idempotencia/idempotente.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { CancelarPedidoCasoDeUso } from '../aplicacao/casos-de-uso/cancelar-pedido.caso-de-uso';
import { CriarPedidoCasoDeUso } from '../aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { ListarPedidosCasoDeUso } from '../aplicacao/casos-de-uso/listar-pedidos.caso-de-uso';
import { ObterPedidoCasoDeUso } from '../aplicacao/casos-de-uso/obter-pedido.caso-de-uso';
import { SolicitarNovoSmsCasoDeUso } from '../aplicacao/casos-de-uso/solicitar-novo-sms.caso-de-uso';
import { filtroPedidos, organizacaoAtiva, paraPedidoDetalhe, paraPedidoResumo } from './mapeadores';
import {
  type CriarPedidoEntrada,
  criarPedidoEsquema,
  type IdPedidoEntrada,
  idPedidoEsquema,
  type ListarPedidosEntrada,
  listarPedidosEsquema,
  type PaginaPedidosResposta,
  type PedidoDetalheResposta,
  paginaPedidosEsquema,
  pedidoDetalheEsquema,
} from './pedidos.esquemas';

/** Pedidos de número da organização ativa (RF03 a RF24 da spec 006). */
@ApiTags('pedidos')
@Controller('pedidos')
export class PedidosControlador {
  constructor(
    private readonly criarPedido: CriarPedidoCasoDeUso,
    private readonly listarPedidos: ListarPedidosCasoDeUso,
    private readonly obterPedido: ObterPedidoCasoDeUso,
    private readonly cancelarPedido: CancelarPedidoCasoDeUso,
    private readonly solicitarNovoSms: SolicitarNovoSmsCasoDeUso,
  ) {}

  @Post()
  @ExigePermissao('pedidos:criar')
  @ExigeContaVerificada()
  @Idempotente()
  @LimitarRequisicoes('financeiro')
  @ApiOperation({ operationId: 'criarPedido', summary: 'Compra um número no nível escolhido' })
  @ApiResponse({ status: 201, standardSchema: pedidoDetalheEsquema })
  async criar(
    @Body({ schema: criarPedidoEsquema }) corpo: CriarPedidoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PedidoDetalheResposta> {
    const detalhe = await this.criarPedido.executar({
      organizacaoId: organizacaoAtiva(usuario),
      usuarioId: usuario.usuarioId,
      chaveApiId: null,
      nivel: corpo.nivel,
      aceiteVendaConcluida: corpo.aceiteVendaConcluida,
      ativacaoWaba: corpo.ativacaoWaba ?? null,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
    return paraPedidoDetalhe(detalhe);
  }

  @Get()
  @ExigePermissao('pedidos:ler')
  @ApiOperation({ operationId: 'listarPedidos', summary: 'Pedidos da organização, paginados' })
  @ApiResponse({ status: 200, standardSchema: paginaPedidosEsquema })
  async listar(
    @Query({ schema: listarPedidosEsquema }) consulta: ListarPedidosEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaPedidosResposta> {
    const pagina = await this.listarPedidos.executar({
      organizacaoId: organizacaoAtiva(usuario),
      ...filtroPedidos(consulta),
    });
    return { ...pagina, itens: pagina.itens.map(paraPedidoResumo) };
  }

  @Get(':id')
  @ExigePermissao('pedidos:ler')
  @ApiOperation({ operationId: 'obterPedido', summary: 'Um pedido com a linha do tempo' })
  @ApiResponse({ status: 200, standardSchema: pedidoDetalheEsquema })
  async obter(
    @Param({ schema: idPedidoEsquema }) parametros: IdPedidoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PedidoDetalheResposta> {
    const detalhe = await this.obterPedido.executar({
      organizacaoId: organizacaoAtiva(usuario),
      pedidoId: parametros.id,
    });
    return paraPedidoDetalhe(detalhe);
  }

  @Post(':id/cancelar')
  @HttpCode(HttpStatus.OK)
  @ExigePermissao('pedidos:criar')
  @Idempotente()
  @ApiOperation({ operationId: 'cancelarPedido', summary: 'Cancela o pedido e libera o valor' })
  @ApiResponse({ status: 200, standardSchema: pedidoDetalheEsquema })
  async cancelar(
    @Param({ schema: idPedidoEsquema }) parametros: IdPedidoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PedidoDetalheResposta> {
    const detalhe = await this.cancelarPedido.executar({
      organizacaoId: organizacaoAtiva(usuario),
      pedidoId: parametros.id,
      usuarioId: usuario.usuarioId,
      chaveApiId: null,
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
    return paraPedidoDetalhe(detalhe);
  }

  @Post(':id/novo-sms')
  @HttpCode(HttpStatus.OK)
  @ExigePermissao('pedidos:criar')
  @ApiOperation({ operationId: 'solicitarNovoSms', summary: 'Pede um novo SMS ao mesmo número' })
  @ApiResponse({ status: 200, standardSchema: pedidoDetalheEsquema })
  async novoSms(
    @Param({ schema: idPedidoEsquema }) parametros: IdPedidoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PedidoDetalheResposta> {
    const detalhe = await this.solicitarNovoSms.executar({
      organizacaoId: organizacaoAtiva(usuario),
      pedidoId: parametros.id,
    });
    return paraPedidoDetalhe(detalhe);
  }
}
