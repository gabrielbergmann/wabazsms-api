import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { AtualizarCotacaoPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/atualizar-cotacao-plataforma.caso-de-uso';
import { ObterCotacaoPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/obter-cotacao-plataforma.caso-de-uso';
import { atorDaRequisicao, paraCotacao } from './mapeadores';
import {
  type CotacaoEntrada,
  type CotacaoResposta,
  cotacaoEntradaEsquema,
  cotacaoRespostaEsquema,
} from './plataforma.esquemas';
import {
  ERROS_ACESSO_PLATAFORMA,
  ERROS_ESCRITA_PLATAFORMA,
  RespostasErro,
} from './respostas-erro.decorator';

/** Cotação do dólar usada no custo dos provedores (spec 010, RF13 e RF14). */
@ApiTags('plataforma')
@Controller('plataforma/cotacao-dolar')
@ExigePermissao('plataforma:ler')
@RespostasErro(ERROS_ACESSO_PLATAFORMA)
export class PlataformaCotacaoControlador {
  constructor(
    private readonly obterCotacao: ObterCotacaoPlataformaCasoDeUso,
    private readonly atualizarCotacao: AtualizarCotacaoPlataformaCasoDeUso,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'obterCotacaoDolarPlataforma', summary: 'Cotação vigente' })
  @ApiResponse({ status: 200, standardSchema: cotacaoRespostaEsquema })
  async obter(): Promise<CotacaoResposta> {
    return paraCotacao(await this.obterCotacao.executar());
  }

  @Put()
  @ExigePermissao('plataforma:configurar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'atualizarCotacaoDolarPlataforma',
    summary: 'Informa a cotação (até 4 casas, de 1 a 20) e a data de referência',
  })
  @ApiResponse({ status: 200, standardSchema: cotacaoRespostaEsquema })
  @RespostasErro(ERROS_ESCRITA_PLATAFORMA, 'PLATAFORMA_COTACAO_INVALIDA')
  async atualizar(
    @Body({ schema: cotacaoEntradaEsquema }) corpo: CotacaoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<CotacaoResposta> {
    const cotacao = await this.atualizarCotacao.executar({
      valor: corpo.valor,
      referenciaEm: corpo.referenciaEm,
      ator: atorDaRequisicao(usuario),
    });
    return paraCotacao(cotacao);
  }
}
