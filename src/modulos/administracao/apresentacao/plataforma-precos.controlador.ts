import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Put } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ExigePermissao } from '../../../compartilhado/apresentacao/acesso/exige-permissao.decorator';
import {
  type UsuarioAutenticado,
  UsuarioAtual,
} from '../../../compartilhado/apresentacao/acesso/usuario-atual.decorator';
import { LimitarRequisicoes } from '../../../compartilhado/apresentacao/limites/limitar-requisicoes.decorator';
import { ErroValidacao } from '../../../compartilhado/dominio/erro-dominio';
import { DefinirPrecoLandingPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/definir-preco-landing-plataforma.caso-de-uso';
import { DefinirPrecoNivelPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/definir-preco-nivel-plataforma.caso-de-uso';
import { ListarPrecosLandingPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-precos-landing-plataforma.caso-de-uso';
import { ListarPrecosNiveisPlataformaCasoDeUso } from '../aplicacao/casos-de-uso/listar-precos-niveis-plataforma.caso-de-uso';
import { atorDaRequisicao, ehPrazoLanding, paraPrecoLanding, paraPrecoNivel } from './mapeadores';
import {
  type ListaPrecosLandingResposta,
  type ListaPrecosNiveisResposta,
  listaPrecosLandingEsquema,
  listaPrecosNiveisEsquema,
  type NivelEntrada,
  nivelEsquema,
  type PrazoHorasEntrada,
  type PrecoEntrada,
  type PrecoLandingResposta,
  type PrecoNivelResposta,
  prazoHorasEsquema,
  precoEntradaEsquema,
  precoLandingRespostaEsquema,
  precoNivelRespostaEsquema,
} from './plataforma.esquemas';
import {
  ERROS_ACESSO_PLATAFORMA,
  ERROS_ESCRITA_PLATAFORMA,
  RespostasErro,
} from './respostas-erro.decorator';

/**
 * Preços por nível de pedido e por prazo de landing (spec 010, RF10 a RF12). Mudanças valem só
 * para pedidos e publicações novos. Leitura para Super Admin e Suporte; escrita só Super Admin.
 */
@ApiTags('plataforma')
@Controller('plataforma')
@ExigePermissao('plataforma:ler')
@RespostasErro(ERROS_ACESSO_PLATAFORMA)
export class PlataformaPrecosControlador {
  constructor(
    private readonly listarPrecosNiveis: ListarPrecosNiveisPlataformaCasoDeUso,
    private readonly definirPrecoNivel: DefinirPrecoNivelPlataformaCasoDeUso,
    private readonly listarPrecosLanding: ListarPrecosLandingPlataformaCasoDeUso,
    private readonly definirPrecoLanding: DefinirPrecoLandingPlataformaCasoDeUso,
  ) {}

  @Get('precos-niveis')
  @ApiOperation({ operationId: 'listarPrecosNiveisPlataforma', summary: 'Preço de cada nível' })
  @ApiResponse({ status: 200, standardSchema: listaPrecosNiveisEsquema })
  async listarNiveis(): Promise<ListaPrecosNiveisResposta> {
    return { itens: (await this.listarPrecosNiveis.executar()).map(paraPrecoNivel) };
  }

  @Put('precos-niveis/:nivel')
  @ExigePermissao('plataforma:configurar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'definirPrecoNivelPlataforma',
    summary: 'Define o preço do nível (100 a 100 000 centavos)',
  })
  @ApiResponse({ status: 200, standardSchema: precoNivelRespostaEsquema })
  @RespostasErro(ERROS_ESCRITA_PLATAFORMA, 'PLATAFORMA_PRECO_INVALIDO')
  async definirNivel(
    @Param({ schema: nivelEsquema }) parametros: NivelEntrada,
    @Body({ schema: precoEntradaEsquema }) corpo: PrecoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PrecoNivelResposta> {
    const preco = await this.definirPrecoNivel.executar({
      nivel: parametros.nivel,
      precoCentavos: corpo.precoCentavos,
      ator: atorDaRequisicao(usuario),
    });
    return paraPrecoNivel(preco);
  }

  @Delete('precos-niveis/:nivel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ExigePermissao('plataforma:configurar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'removerPrecoNivelPlataforma',
    summary: 'Remove o preço: o nível fica indisponível para compra',
  })
  @ApiResponse({ status: 204, description: 'Preço removido.' })
  @RespostasErro(ERROS_ESCRITA_PLATAFORMA)
  async removerNivel(
    @Param({ schema: nivelEsquema }) parametros: NivelEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.definirPrecoNivel.executar({
      nivel: parametros.nivel,
      precoCentavos: null,
      ator: atorDaRequisicao(usuario),
    });
  }

  @Get('precos-landing')
  @ApiOperation({ operationId: 'listarPrecosLandingPlataforma', summary: 'Preço de cada prazo' })
  @ApiResponse({ status: 200, standardSchema: listaPrecosLandingEsquema })
  async listarLanding(): Promise<ListaPrecosLandingResposta> {
    return { itens: (await this.listarPrecosLanding.executar()).map(paraPrecoLanding) };
  }

  @Put('precos-landing/:prazoHoras')
  @ExigePermissao('plataforma:configurar')
  @LimitarRequisicoes('plataforma')
  @ApiOperation({
    operationId: 'definirPrecoLandingPlataforma',
    summary: 'Define o preço do prazo de landing (24, 48 ou 72 horas)',
  })
  @ApiResponse({ status: 200, standardSchema: precoLandingRespostaEsquema })
  @RespostasErro(ERROS_ESCRITA_PLATAFORMA, 'PLATAFORMA_PRECO_INVALIDO')
  async definirLanding(
    @Param({ schema: prazoHorasEsquema }) parametros: PrazoHorasEntrada,
    @Body({ schema: precoEntradaEsquema }) corpo: PrecoEntrada,
    @UsuarioAtual() usuario: UsuarioAutenticado,
  ): Promise<PrecoLandingResposta> {
    const prazoHoras = parametros.prazoHoras;
    if (!ehPrazoLanding(prazoHoras)) {
      throw new ErroValidacao([{ campo: 'prazoHoras', mensagem: 'Prazo desconhecido.' }]);
    }
    const preco = await this.definirPrecoLanding.executar({
      prazoHoras,
      precoCentavos: corpo.precoCentavos,
      ator: atorDaRequisicao(usuario),
    });
    return paraPrecoLanding(preco);
  }
}
