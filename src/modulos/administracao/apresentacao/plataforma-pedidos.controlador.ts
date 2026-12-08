import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { Idempotente } from '../../../compartilhado/apresentacao/idempotencia/idempotente.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { EstornarPedidoManualmenteCasoDeUso } from '../aplicacao/casos-de-uso/estornar-pedido-manualmente.caso-de-uso';
import { ListarPedidosPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-pedidos-plataforma.caso-de-uso';
import { ObterPedidoPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/obter-pedido-plataforma.caso-de-uso';
import {
  atorDaRequisicao,
  paraEstorno,
  paraPagina,
  paraPedidoDetalhe,
  paraPedidoResumo,
} from './mapeadores';
import {
  type EstornoCaminhoEntrada,
  type EstornoEntrada,
  type EstornoResposta,
  estornoCaminhoEsquema,
  estornoEntradaEsquema,
  estornoRespostaEsquema,
  type IdEntrada,
  idEsquema,
  type ListarPedidosEntrada,
  listarPedidosEsquema,
  type PaginaPedidosResposta,
  type PedidoDetalheResposta,
  paginaPedidosEsquema,
  pedidoDetalheEsquema,
} from './plataforma.esquemas';
import {
  ERROS_ACESSO_PLATAFORMA,
  ERROS_ESCRITA_PLATAFORMA,
  ERROS_IDEMPOTENCIA,
  RespostasErro,
} from './respostas-erro.decorator';

/**
 * Pedidos de todas as organizações com custo e margem (spec 010, RF21) e estorno manual
 * (RF27 e RF28). Nunca expõe o código recebido nem o texto do SMS.
 */
@ApiTags('plataforma')
@Controller('plataforma')
@ExigePermissao('plataforma:ler')
@RespostasErro(ERROS_ACESSO_PLATAFORMA)
export class PlataformaPedidosControlador {
  constructor(
    private readonly listarPedidos: ListarPedidosPlataformaCasoDeUso,
    private readonly obterPedido: ObterPedidoPlataformaCasoDeUso,
    private readonly estornarPedido: EstornarPedidoManualmenteCasoDeUso,
  ) {}

  @Get('pedidos')
  @ApiOperation({ operationId: 'listarPedidosPlataforma', summary: 'Pedidos com custo e margem' })
  @ApiResponse({ status: 200, standardSchema: paginaPedidosEsquema })
  @RespostasErro('VALIDACAO_ENTRADA_INVALIDA')
  async listar(
    @Query({ schema: listarPedidosEsquema }) consulta: ListarPedidosEntrada,
  ): Promise<PaginaPedidosResposta> {
    const pagina = await this.listarPedidos.executar({
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.organizacaoId === undefined ? {} : { organizacaoId: consulta.organizacaoId }),
      ...(consulta.status === undefined ? {} : { status: [consulta.status] }),
      ...(consulta.nivel === undefined ? {} : { nivel: consulta.nivel }),
      ...(consulta.de === undefined ? {} : { de: consulta.de }),
      ...(consulta.ate === undefined ? {} : { ate: consulta.ate }),
    });
    return paraPagina(pagina, paraPedidoResumo);
  }

  @Get('pedidos/:id')
  @ApiOperation({
    operationId: 'obterPedidoPlataforma',
    summary: 'Pedido com tentativas, lançamentos, estornos e ativação',
  })
  @ApiResponse({ status: 200, standardSchema: pedidoDetalheEsquema })
  @RespostasErro('PLATAFORMA_PEDIDO_NAO_ENCONTRADO')
  async obter(@Param({ schema: idEsquema }) parametros: IdEntrada): Promise<PedidoDetalheResposta> {
    return paraPedidoDetalhe(await this.obterPedido.executar({ pedidoId: parametros.id }));
  }

  @Post('organizacoes/:organizacaoId/pedidos/:pedidoId/estornos')
  @ExigePermissao('plataforma:financeiro')
  @Idempotente({ escopoParametro: 'organizacaoId' })
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'estornarPedidoPlataforma',
    summary: 'Estorno manual, parcial ou total, até o valor capturado',
  })
  @ApiResponse({ status: 201, standardSchema: estornoRespostaEsquema })
  @RespostasErro(
    ERROS_ESCRITA_PLATAFORMA,
    ERROS_IDEMPOTENCIA,
    'PLATAFORMA_MOTIVO_OBRIGATORIO',
    'PLATAFORMA_PEDIDO_NAO_ENCONTRADO',
    'PLATAFORMA_ESTORNO_INVALIDO',
  )
  async estornar(
    @Param({ schema: estornoCaminhoEsquema }) parametros: EstornoCaminhoEntrada,
    @Body({ schema: estornoEntradaEsquema }) corpo: EstornoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<EstornoResposta> {
    const estorno = await this.estornarPedido.executar({
      organizacaoId: parametros.organizacaoId,
      pedidoId: parametros.pedidoId,
      valorCentavos: corpo.valorCentavos,
      motivo: corpo.motivo,
      ator: atorDaRequisicao(usuario),
    });
    return paraEstorno(estorno);
  }
}
