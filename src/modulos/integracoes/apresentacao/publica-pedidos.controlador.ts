import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Idempotente } from '../../../compartilhado/apresentacao/idempotencia/idempotente.decorator';
import { CancelarPedidoPublicoCasoDeUso } from '../aplicacao/casos-de-uso/cancelar-pedido-publico.caso-de-uso';
import { CriarPedidoPublicoCasoDeUso } from '../aplicacao/casos-de-uso/criar-pedido-publico.caso-de-uso';
import { ListarPedidosPublicosCasoDeUso } from '../aplicacao/casos-de-uso/listar-pedidos-publicos.caso-de-uso';
import { ObterPedidoPublicoCasoDeUso } from '../aplicacao/casos-de-uso/obter-pedido-publico.caso-de-uso';
import { SolicitarNovoSmsPublicoCasoDeUso } from '../aplicacao/casos-de-uso/solicitar-novo-sms-publico.caso-de-uso';
import type {
  AutorChaveApi,
  PaginaPedidosPublicos,
  PedidoPublico,
} from '../aplicacao/contratos-publicos';
import { AutenticacaoChaveApi } from './autenticacao-chave-api.decorator';
import { ChaveApiAtual } from './chave-api-atual.decorator';
import { EscoposChaveApi } from './escopos-chave-api.decorator';
import {
  type CriarPedidoPublicoEntrada,
  criarPedidoPublicoEsquema,
  type IdEntrada,
  idEsquema,
  type ListarPedidosPublicosEntrada,
  listarPedidosPublicosEsquema,
  paginaPedidosPublicosEsquema,
  pedidoPublicoEsquema,
} from './integracoes.esquemas';
import { filtroPedidosPublicos } from './mapeadores';
import { ERROS_AUTENTICACAO_CHAVE, RespostasErro } from './respostas-erro.decorator';

/**
 * Pedidos pela API pública (spec 009, RF13 a RF15): os mesmos casos de uso e a mesma
 * representação do app (spec 006), em nome de quem criou a chave (ADR-003).
 */
@ApiTags('API pública')
@Controller('publica/pedidos')
@AutenticacaoChaveApi()
export class PublicaPedidosControlador {
  constructor(
    private readonly criarPedido: CriarPedidoPublicoCasoDeUso,
    private readonly listarPedidos: ListarPedidosPublicosCasoDeUso,
    private readonly obterPedido: ObterPedidoPublicoCasoDeUso,
    private readonly solicitarNovoSms: SolicitarNovoSmsPublicoCasoDeUso,
    private readonly cancelarPedido: CancelarPedidoPublicoCasoDeUso,
  ) {}

  @Post()
  @EscoposChaveApi('NUMEROS_COMPRAR')
  @Idempotente()
  @ApiOperation({
    operationId: 'criarPedidoPublico',
    summary: 'Compra um número no nível escolhido (exige Idempotency-Key)',
  })
  @ApiResponse({ status: 201, standardSchema: pedidoPublicoEsquema })
  @RespostasErro(
    ERROS_AUTENTICACAO_CHAVE,
    'VALIDACAO_ENTRADA_INVALIDA',
    'IDEMPOTENCIA_CHAVE_AUSENTE',
    'IDEMPOTENCIA_CHAVE_INVALIDA',
    'IDEMPOTENCIA_CORPO_DIFERENTE',
    'IDEMPOTENCIA_EM_PROCESSAMENTO',
    'CARTEIRA_SALDO_INSUFICIENTE',
    'PEDIDO_NIVEL_INDISPONIVEL',
    'PEDIDO_LIMITE_EM_ANDAMENTO',
    'PEDIDO_SEM_NUMERO_DISPONIVEL',
  )
  async criar(
    @Body({ schema: criarPedidoPublicoEsquema }) corpo: CriarPedidoPublicoEntrada,
    @ChaveApiAtual() autor: AutorChaveApi,
  ): Promise<PedidoPublico> {
    return this.criarPedido.executar({ autor, nivel: corpo.nivel });
  }

  @Get()
  @EscoposChaveApi('PEDIDOS_LER')
  @ApiOperation({
    operationId: 'listarPedidosPublicos',
    summary: 'Pedidos da organização da chave, paginados',
  })
  @ApiResponse({ status: 200, standardSchema: paginaPedidosPublicosEsquema })
  @RespostasErro(ERROS_AUTENTICACAO_CHAVE, 'VALIDACAO_ENTRADA_INVALIDA')
  async listar(
    @Query({ schema: listarPedidosPublicosEsquema }) consulta: ListarPedidosPublicosEntrada,
    @ChaveApiAtual() autor: AutorChaveApi,
  ): Promise<PaginaPedidosPublicos> {
    return this.listarPedidos.executar({
      organizacaoId: autor.organizacaoId,
      filtro: filtroPedidosPublicos(consulta),
    });
  }

  @Get(':id')
  @EscoposChaveApi('PEDIDOS_LER')
  @ApiOperation({ operationId: 'obterPedidoPublico', summary: 'Um pedido com a linha do tempo' })
  @ApiResponse({ status: 200, standardSchema: pedidoPublicoEsquema })
  @RespostasErro(ERROS_AUTENTICACAO_CHAVE, 'PEDIDO_NAO_ENCONTRADO')
  async obter(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @ChaveApiAtual() autor: AutorChaveApi,
  ): Promise<PedidoPublico> {
    return this.obterPedido.executar({
      organizacaoId: autor.organizacaoId,
      pedidoId: parametros.id,
    });
  }

  @Post(':id/novo-sms')
  @HttpCode(HttpStatus.OK)
  @EscoposChaveApi('NUMEROS_COMPRAR')
  @Idempotente({ opcional: true })
  @ApiOperation({
    operationId: 'solicitarNovoSmsPublico',
    summary: 'Pede um novo SMS ao mesmo número (Idempotency-Key opcional)',
  })
  @ApiResponse({ status: 200, standardSchema: pedidoPublicoEsquema })
  @RespostasErro(
    ERROS_AUTENTICACAO_CHAVE,
    'PEDIDO_NAO_ENCONTRADO',
    'PEDIDO_NOVO_SMS_INDISPONIVEL',
    'IDEMPOTENCIA_CHAVE_INVALIDA',
    'IDEMPOTENCIA_CORPO_DIFERENTE',
    'IDEMPOTENCIA_EM_PROCESSAMENTO',
  )
  async novoSms(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @ChaveApiAtual() autor: AutorChaveApi,
  ): Promise<PedidoPublico> {
    return this.solicitarNovoSms.executar({
      organizacaoId: autor.organizacaoId,
      pedidoId: parametros.id,
    });
  }

  @Post(':id/cancelar')
  @HttpCode(HttpStatus.OK)
  @EscoposChaveApi('NUMEROS_COMPRAR')
  @Idempotente()
  @ApiOperation({
    operationId: 'cancelarPedidoPublico',
    summary: 'Cancela o pedido e libera o valor (exige Idempotency-Key)',
  })
  @ApiResponse({ status: 200, standardSchema: pedidoPublicoEsquema })
  @RespostasErro(
    ERROS_AUTENTICACAO_CHAVE,
    'IDEMPOTENCIA_CHAVE_AUSENTE',
    'IDEMPOTENCIA_CHAVE_INVALIDA',
    'IDEMPOTENCIA_CORPO_DIFERENTE',
    'IDEMPOTENCIA_EM_PROCESSAMENTO',
    'PEDIDO_NAO_ENCONTRADO',
    'PEDIDO_CANCELAMENTO_NAO_PERMITIDO',
    'PEDIDO_CANCELAMENTO_ANTES_DO_TEMPO',
    'PEDIDO_CODIGO_JA_RECEBIDO',
  )
  async cancelar(
    @Param({ schema: idEsquema }) parametros: IdEntrada,
    @ChaveApiAtual() autor: AutorChaveApi,
  ): Promise<PedidoPublico> {
    return this.cancelarPedido.executar({ autor, pedidoId: parametros.id });
  }
}
