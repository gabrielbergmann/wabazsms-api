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
import { Dinheiro } from '../../../compartilhado/dominio/dinheiro';
import { CriarRecargaCasoDeUso } from '../aplicacao/casos-de-uso/criar-recarga.caso-de-uso';
import { ListarRecargasCasoDeUso } from '../aplicacao/casos-de-uso/listar-recargas.caso-de-uso';
import { ObterRecargaCasoDeUso } from '../aplicacao/casos-de-uso/obter-recarga.caso-de-uso';
import { SimularPagamentoCasoDeUso } from '../aplicacao/casos-de-uso/simular-pagamento.caso-de-uso';
import { organizacaoAtiva, paraRecargaResposta } from './mapeadores';
import {
  type CriarRecargaEntrada,
  criarRecargaEsquema,
  type IdRecargaEntrada,
  idRecargaEsquema,
  type ListarRecargasEntrada,
  listarRecargasEsquema,
  type PaginaRecargasResposta,
  paginaRecargasEsquema,
  type RecargaResposta,
  recargaEsquema,
  type SimularPagamentoEntrada,
  simularPagamentoEsquema,
} from './recargas.esquemas';

/** Recargas Pix da organização ativa (RF19, RF29, RF30 da spec 004). */
@ApiTags('recargas')
@Controller('recargas')
export class RecargasControlador {
  constructor(
    private readonly criarRecarga: CriarRecargaCasoDeUso,
    private readonly listarRecargas: ListarRecargasCasoDeUso,
    private readonly obterRecarga: ObterRecargaCasoDeUso,
    private readonly simularPagamento: SimularPagamentoCasoDeUso,
  ) {}

  @Post()
  @ExigePermissao('carteira:recarregar')
  @ExigeContaVerificada()
  @Idempotente()
  @LimitarRequisicoes('financeiro')
  @ApiOperation({ operationId: 'criarRecarga', summary: 'Cria uma recarga Pix da carteira' })
  @ApiResponse({ status: 201, standardSchema: recargaEsquema })
  async criar(
    @Body({ schema: criarRecargaEsquema }) corpo: CriarRecargaEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<RecargaResposta> {
    const recarga = await this.criarRecarga.executar({
      organizacaoId: organizacaoAtiva(usuario),
      usuarioId: usuario.usuarioId,
      valor: Dinheiro.deCentavosNumero(corpo.valorCentavos),
      ip: usuario.ip,
      rastreio: usuario.requestId,
    });
    return paraRecargaResposta(recarga);
  }

  @Get()
  @ExigePermissao('carteira:ler-extrato')
  @ApiOperation({ operationId: 'listarRecargas', summary: 'Recargas da organização, paginadas' })
  @ApiResponse({ status: 200, standardSchema: paginaRecargasEsquema })
  async listar(
    @Query({ schema: listarRecargasEsquema }) consulta: ListarRecargasEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PaginaRecargasResposta> {
    const pagina = await this.listarRecargas.executar({
      organizacaoId: organizacaoAtiva(usuario),
      pagina: consulta.pagina,
      tamanho: consulta.tamanho,
      ...(consulta.status === undefined ? {} : { status: consulta.status }),
    });
    return { ...pagina, itens: pagina.itens.map(paraRecargaResposta) };
  }

  @Get(':id')
  @ExigePermissao('carteira:ler-extrato')
  @ApiOperation({ operationId: 'obterRecarga', summary: 'Uma recarga pelo id' })
  @ApiResponse({ status: 200, standardSchema: recargaEsquema })
  async obter(
    @Param({ schema: idRecargaEsquema }) parametros: IdRecargaEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<RecargaResposta> {
    return paraRecargaResposta(
      await this.obterRecarga.executar({
        id: parametros.id,
        organizacaoId: organizacaoAtiva(usuario),
      }),
    );
  }

  @Post(':id/simular-pagamento')
  @HttpCode(HttpStatus.ACCEPTED)
  @ExigePermissao('carteira:recarregar')
  @ApiOperation({
    operationId: 'simularPagamentoRecarga',
    summary: 'Simula o pagamento do Pix (só no ambiente local, com o Pix simulado)',
  })
  async simular(
    @Param({ schema: idRecargaEsquema }) parametros: IdRecargaEntrada,
    @Body({ schema: simularPagamentoEsquema }) corpo: SimularPagamentoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    const valorPago = corpo?.valorPagoCentavos;
    await this.simularPagamento.executar({
      recargaId: parametros.id,
      organizacaoId: organizacaoAtiva(usuario),
      ...(valorPago === undefined ? {} : { valorPago: Dinheiro.deCentavosNumero(valorPago) }),
    });
  }
}
